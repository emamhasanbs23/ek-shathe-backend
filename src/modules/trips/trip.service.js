const { Op } = require("sequelize");
const {
  sequelize,
  Trip,
  TripMember,
  JoinRequest,
  TripInvitation,
  User,
  SettlementSnapshot,
  Settlement,
  SettlementPayment,
} = require("../../models");
const AppError = require("../../common/AppError");
const {
  TRIP_TTL_SECONDS,
  DISCOVER_TTL_SECONDS,
  tripKey,
  DISCOVER_KEY,
  cacheGet,
  cacheSet,
  invalidateTripCaches,
} = require("../../utils/cache.util");
const { enqueueNotification } = require("../../queues/enqueueNotification");
const { buildAvatarUrl } = require("../../config/s3");

const emptyToNull = (value) => {
  if (value === undefined || value === null) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  return value;
};

const countActiveMembers = async (tripId, transaction) =>
  TripMember.count({
    where: { tripId, status: "ACTIVE" },
    transaction,
  });

const toTripDto = (trip, memberCount) => {
  const plain = typeof trip.toJSON === "function" ? trip.toJSON() : trip;
  const capacity = Number(plain.capacity);
  return {
    id: plain.id,
    title: plain.title ?? null,
    description: plain.description ?? null,
    origin: plain.origin ?? null,
    destination: plain.destination,
    startDate: plain.startDate,
    endDate: plain.endDate,
    capacity,
    organizerId: plain.organizerId,
    status: plain.status,
    memberCount,
    seatsLeft: Math.max(0, capacity - memberCount),
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
};

const userNameFrom = (plain) => {
  if (plain.user && plain.user.name) return plain.user.name;
  return null;
};

const toJoinRequestDto = (request) => {
  const plain =
    typeof request.toJSON === "function" ? request.toJSON() : request;
  return {
    id: plain.id,
    tripId: plain.tripId,
    userId: plain.userId,
    userName: userNameFrom(plain),
    avatarUrl: buildAvatarUrl(
      plain.user && plain.user.avatarKey != null ? plain.user.avatarKey : null
    ),
    message: plain.message ?? null,
    status: plain.status,
    decidedAt: plain.decidedAt ?? null,
    decidedBy: plain.decidedBy ?? null,
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
};

const toMemberDto = (member) => {
  const plain = typeof member.toJSON === "function" ? member.toJSON() : member;
  const avatarKey =
    plain.user && plain.user.avatarKey != null ? plain.user.avatarKey : null;
  return {
    id: plain.id,
    tripId: plain.tripId,
    userId: plain.userId,
    userName: userNameFrom(plain),
    avatarUrl: buildAvatarUrl(avatarKey),
    role: plain.role,
    status: plain.status,
    joinedAt: plain.joinedAt,
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
};

const userInclude = {
  model: User,
  as: "user",
  attributes: ["id", "name", "avatarKey"],
};

const assertOrganizer = (trip, userId) => {
  if (Number(trip.organizerId) !== Number(userId)) {
    throw new AppError("Only the trip organizer can perform this action", 403);
  }
};

const findTripOrThrow = async (tripId, options = {}) => {
  const trip = await Trip.findByPk(tripId, options);
  if (!trip) {
    throw new AppError("Trip not found", 404);
  }
  return trip;
};

const createTrip = async ({
  userId,
  destination,
  startDate,
  endDate,
  capacity,
  title,
  description,
  origin,
}) => {
  const dto = await sequelize.transaction(async (t) => {
    const trip = await Trip.create(
      {
        destination,
        startDate,
        endDate,
        capacity,
        title: emptyToNull(title),
        description: emptyToNull(description),
        origin: emptyToNull(origin),
        organizerId: userId,
        status: "OPEN",
      },
      { transaction: t }
    );

    await TripMember.create(
      {
        tripId: trip.id,
        userId,
        role: "ORGANIZER",
        status: "ACTIVE",
        joinedAt: new Date(),
      },
      { transaction: t }
    );

    return toTripDto(trip, 1);
  });
  await invalidateTripCaches(dto.id);
  return dto;
};

// Keyword search covers the route only (source + destination).
const KEYWORD_FIELDS = ["origin", "destination"];

/** Escapes LIKE wildcards so user input is matched literally. */
const escapeLike = (value) => value.replace(/[\\%_]/g, (ch) => `\\${ch}`);

/** Sequelize condition matching [q] (case-insensitive) on origin or destination. */
const keywordCondition = (q) => {
  const keyword = typeof q === "string" ? q.trim() : "";
  if (!keyword) return null;
  const pattern = `%${escapeLike(keyword)}%`;
  return {
    [Op.or]: KEYWORD_FIELDS.map((f) => ({ [f]: { [Op.iLike]: pattern } })),
  };
};

/**
 * Containment: the whole trip falls inside the range,
 * trip.start >= from AND trip.end <= to (both days inclusive, UTC; either
 * bound optional).
 */
const dateRangeConditions = (from, to) => {
  const conditions = [];
  if (from) {
    conditions.push({
      startDate: { [Op.gte]: new Date(`${from}T00:00:00.000Z`) },
    });
  }
  if (to) {
    conditions.push({
      endDate: { [Op.lte]: new Date(`${to}T23:59:59.999Z`) },
    });
  }
  return conditions;
};

const listMine = async (userId, { q } = {}) => {
  const keyword = keywordCondition(q);
  const memberships = await TripMember.findAll({
    where: { userId, status: "ACTIVE" },
    include: [
      {
        model: Trip,
        as: "trip",
        required: true,
        ...(keyword ? { where: keyword } : {}),
      },
    ],
    order: [[{ model: Trip, as: "trip" }, "createdAt", "DESC"]],
  });

  const trips = memberships.map((m) => m.trip).filter(Boolean);
  const result = [];
  for (const trip of trips) {
    const memberCount = await countActiveMembers(trip.id);
    result.push(toTripDto(trip, memberCount));
  }
  return result;
};

/**
 * Personalises the shared discover list for [userId]:
 * - drops trips the user organizes or has already joined (ACTIVE member) —
 *   those live in My Trips;
 * - keeps trips with a PENDING join request and tags them with
 *   `joinRequestStatus: "PENDING"` so the client can show "request sent".
 * Rejected requests are ignored, so the user may request again.
 */
const personalizeDiscover = async (trips, userId) => {
  if (userId == null || trips.length === 0) return trips;
  const tripIds = trips.map((t) => t.id);

  const [memberships, pendingRequests] = await Promise.all([
    TripMember.findAll({
      where: { userId, status: "ACTIVE", tripId: tripIds },
      attributes: ["tripId"],
    }),
    JoinRequest.findAll({
      where: { userId, status: "PENDING", tripId: tripIds },
      attributes: ["tripId"],
    }),
  ]);

  const joined = new Set(memberships.map((m) => Number(m.tripId)));
  const pending = new Set(pendingRequests.map((r) => Number(r.tripId)));

  return trips
    .filter(
      (t) =>
        Number(t.organizerId) !== Number(userId) && !joined.has(Number(t.id))
    )
    .map((t) => ({
      ...t,
      joinRequestStatus: pending.has(Number(t.id)) ? "PENDING" : null,
    }));
};

/**
 * Open trips with free seats that the caller can still join. The unfiltered
 * list is cached once for everyone; per-user changes are applied after the
 * cache read so one user's view is never served to another.
 */
const discover = async ({ userId, q, from, to } = {}) => {
  const keyword = keywordCondition(q);
  const dateConditions = dateRangeConditions(from, to);
  const isFiltered = Boolean(keyword) || dateConditions.length > 0;

  // Only the unfiltered list is cached; filtered queries are too varied.
  if (!isFiltered) {
    const cached = await cacheGet(DISCOVER_KEY);
    if (cached) return personalizeDiscover(cached, userId);
  }

  const and = [...dateConditions];
  if (keyword) and.push(keyword);

  const trips = await Trip.findAll({
    where: { status: "OPEN", ...(and.length ? { [Op.and]: and } : {}) },
    order: [["createdAt", "DESC"]],
  });

  const result = [];
  for (const trip of trips) {
    const memberCount = await countActiveMembers(trip.id);
    if (memberCount < trip.capacity) {
      result.push(toTripDto(trip, memberCount));
    }
  }
  if (!isFiltered) {
    await cacheSet(DISCOVER_KEY, result, DISCOVER_TTL_SECONDS);
  }
  return personalizeDiscover(result, userId);
};

const getTripById = async (tripId) => {
  const key = tripKey(tripId);
  const cached = await cacheGet(key);
  if (cached) return cached;

  const trip = await findTripOrThrow(tripId);
  const memberCount = await countActiveMembers(trip.id);
  const dto = toTripDto(trip, memberCount);
  await cacheSet(key, dto, TRIP_TTL_SECONDS);
  return dto;
};

const createJoinRequest = async ({ tripId, userId, message }) => {
  const trip = await findTripOrThrow(tripId);

  if (trip.status !== "OPEN") {
    throw new AppError(
      "Join requests are only allowed while the trip is OPEN",
      409
    );
  }

  const memberCount = await countActiveMembers(trip.id);
  if (memberCount >= trip.capacity) {
    throw new AppError("Trip is full", 409);
  }

  const existingMember = await TripMember.findOne({
    where: { tripId, userId, status: "ACTIVE" },
  });
  if (existingMember) {
    throw new AppError("Already a member of this trip", 409);
  }

  const pending = await JoinRequest.findOne({
    where: { tripId, userId, status: "PENDING" },
  });
  if (pending) {
    throw new AppError("A pending join request already exists", 409);
  }

  const request = await JoinRequest.create({
    tripId,
    userId,
    message: emptyToNull(message),
    status: "PENDING",
  });

  await request.reload({ include: [userInclude] });
  const dto = toJoinRequestDto(request);
  await enqueueNotification({
    type: "JOIN_REQUESTED",
    tripId,
    actorUserId: userId,
    meta: { actorName: dto.userName },
  });
  return dto;
};

const listJoinRequests = async ({ tripId, userId, status }) => {
  const trip = await findTripOrThrow(tripId);
  assertOrganizer(trip, userId);

  const where = { tripId };
  if (status) where.status = status;

  const requests = await JoinRequest.findAll({
    where,
    include: [userInclude],
    order: [["createdAt", "DESC"]],
  });

  return requests.map(toJoinRequestDto);
};

/** The viewer's most recent join request for this trip, or null. */
const getMyJoinRequest = async ({ tripId, userId }) => {
  await findTripOrThrow(tripId);

  const request = await JoinRequest.findOne({
    where: { tripId, userId },
    include: [userInclude],
    order: [["createdAt", "DESC"]],
  });

  return request ? toJoinRequestDto(request) : null;
};

const acceptJoinRequest = async ({ tripId, requestId, userId }) => {
  const result = await sequelize.transaction(async (t) => {
    const trip = await Trip.findByPk(tripId, {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    if (!trip) {
      throw new AppError("Trip not found", 404);
    }
    assertOrganizer(trip, userId);

    const request = await JoinRequest.findOne({
      where: { id: requestId, tripId },
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    if (!request) {
      throw new AppError("Join request not found", 404);
    }
    if (request.status !== "PENDING") {
      throw new AppError("Join request is not pending", 409);
    }

    if (trip.status !== "OPEN") {
      throw new AppError(
        "Cannot accept join requests unless the trip is OPEN",
        409
      );
    }

    const memberCount = await countActiveMembers(trip.id, t);
    if (memberCount >= trip.capacity) {
      throw new AppError("Trip is full", 409);
    }

    const alreadyMember = await TripMember.findOne({
      where: { tripId, userId: request.userId, status: "ACTIVE" },
      transaction: t,
    });
    if (alreadyMember) {
      throw new AppError("User is already a member of this trip", 409);
    }

    const now = new Date();
    const member = await TripMember.create(
      {
        tripId,
        userId: request.userId,
        role: "MEMBER",
        status: "ACTIVE",
        joinedAt: now,
      },
      { transaction: t }
    );

    await request.update(
      {
        status: "ACCEPTED",
        decidedAt: now,
        decidedBy: userId,
      },
      { transaction: t }
    );

    // An invitation still waiting for this user is moot now that they are in;
    // leaving it PENDING would keep them on the organizer's "Invited" list.
    await TripInvitation.update(
      { status: "ACCEPTED", decidedAt: now },
      {
        where: { tripId, invitedUserId: request.userId, status: "PENDING" },
        transaction: t,
      }
    );

    await member.reload({ include: [userInclude], transaction: t });
    await request.reload({ include: [userInclude], transaction: t });

    const newCount = memberCount + 1;
    return {
      request: toJoinRequestDto(request),
      member: toMemberDto(member),
      trip: {
        id: trip.id,
        memberCount: newCount,
        seatsLeft: Math.max(0, trip.capacity - newCount),
        capacity: trip.capacity,
        status: trip.status,
      },
    };
  });
  await invalidateTripCaches(tripId);
  await enqueueNotification({
    type: "JOIN_ACCEPTED",
    tripId,
    actorUserId: userId,
    meta: { targetUserId: result.request.userId },
  });
  return result;
};

const rejectJoinRequest = async ({ tripId, requestId, userId }) => {
  const dto = await sequelize.transaction(async (t) => {
    const trip = await findTripOrThrow(tripId, { transaction: t });
    assertOrganizer(trip, userId);

    const request = await JoinRequest.findOne({
      where: { id: requestId, tripId },
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    if (!request) {
      throw new AppError("Join request not found", 404);
    }
    if (request.status !== "PENDING") {
      throw new AppError("Join request is not pending", 409);
    }

    await request.update(
      {
        status: "REJECTED",
        decidedAt: new Date(),
        decidedBy: userId,
      },
      { transaction: t }
    );

    return toJoinRequestDto(request);
  });
  await enqueueNotification({
    type: "JOIN_REJECTED",
    tripId,
    actorUserId: userId,
    meta: { targetUserId: dto.userId },
  });
  return dto;
};

const listMembers = async (tripId) => {
  await findTripOrThrow(tripId);

  const members = await TripMember.findAll({
    where: { tripId, status: "ACTIVE" },
    include: [userInclude],
    order: [
      ["role", "ASC"],
      ["joinedAt", "ASC"],
    ],
  });

  return members.map(toMemberDto);
};

const updateTripStatus = async ({ tripId, userId, status }) => {
  const trip = await findTripOrThrow(tripId);
  assertOrganizer(trip, userId);

  if (trip.status !== "OPEN") {
    throw new AppError("Only OPEN trips can change status", 409);
  }
  if (status !== "STARTED" && status !== "CANCELLED") {
    throw new AppError("Invalid status transition", 409);
  }

  const memberCount = await countActiveMembers(trip.id);
  if (status === "STARTED" && memberCount < 2) {
    throw new AppError("At least 2 members are required to start a trip", 409);
  }

  await trip.update({ status });
  const dto = toTripDto(trip, memberCount);
  await invalidateTripCaches(tripId);
  if (status === "STARTED") {
    await enqueueNotification({
      type: "TRIP_STARTED",
      tripId,
      actorUserId: userId,
    });
  }
  return dto;
};

const completeTrip = async ({ tripId, userId }) => {
  const dto = await sequelize.transaction(async (t) => {
    const trip = await findTripOrThrow(tripId, {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    assertOrganizer(trip, userId);

    if (trip.status !== "SETTLING") {
      throw new AppError("Only SETTLING trips can be completed", 409);
    }

    const snapshot = await SettlementSnapshot.findOne({
      where: { tripId, status: "ACTIVE" },
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    if (!snapshot) {
      throw new AppError("No active settlement snapshot found", 409);
    }

    const settlements = await Settlement.findAll({
      where: { snapshotId: snapshot.id },
      include: [{ model: SettlementPayment, as: "payment" }],
      transaction: t,
    });
    const allConfirmed = settlements.every(
      (s) => s.payment && s.payment.status === "CONFIRMED"
    );
    if (!allConfirmed) {
      throw new AppError(
        "All settlement payments must be CONFIRMED before completing the trip",
        409
      );
    }

    await trip.update({ status: "COMPLETED" }, { transaction: t });
    const memberCount = await countActiveMembers(trip.id, t);
    return toTripDto(trip, memberCount);
  });
  await invalidateTripCaches(tripId);
  await enqueueNotification({
    type: "TRIP_COMPLETED",
    tripId,
    actorUserId: userId,
  });
  return dto;
};

module.exports = {
  // Shared with the bookmarks module so saved trips use the same shape.
  toTripDto,
  countActiveMembers,
  createTrip,
  listMine,
  discover,
  getTripById,
  createJoinRequest,
  listJoinRequests,
  getMyJoinRequest,
  acceptJoinRequest,
  rejectJoinRequest,
  listMembers,
  updateTripStatus,
  completeTrip,
};
