const { Op } = require("sequelize");
const {
  sequelize,
  Trip,
  TripMember,
  JoinRequest,
  TripInvitation,
  User,
} = require("../../models");
const AppError = require("../../common/AppError");
const { invalidateTripCaches } = require("../../utils/cache.util");
const { enqueueNotification } = require("../../queues/enqueueNotification");
const { buildAvatarUrl } = require("../../config/s3");

const MAX_SEARCH_RESULTS = 20;

const userAttributes = ["id", "name", "email", "avatarKey"];

const invitedUserInclude = {
  model: User,
  as: "invitedUser",
  attributes: userAttributes,
};

/** "john.doe@gmail.com" -> "j***@gmail.com" */
const maskEmail = (email) => {
  if (typeof email !== "string") return null;
  const at = email.indexOf("@");
  if (at <= 0) return null;
  return `${email[0]}***${email.slice(at)}`;
};

const toInvitationDto = (invitation) => {
  const plain =
    typeof invitation.toJSON === "function" ? invitation.toJSON() : invitation;
  const user = plain.invitedUser || null;
  return {
    id: plain.id,
    tripId: plain.tripId,
    invitedUserId: plain.invitedUserId,
    invitedBy: plain.invitedBy,
    userName: user ? user.name : null,
    avatarUrl: buildAvatarUrl(user && user.avatarKey ? user.avatarKey : null),
    status: plain.status,
    decidedAt: plain.decidedAt ?? null,
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
};

const escapeLike = (value) => value.replace(/[\\%_]/g, (ch) => `\\${ch}`);

const findTripOrThrow = async (tripId, options = {}) => {
  const trip = await Trip.findByPk(tripId, options);
  if (!trip) throw new AppError("Trip not found", 404);
  return trip;
};

const assertOrganizer = (trip, userId) => {
  if (Number(trip.organizerId) !== Number(userId)) {
    throw new AppError("Only the trip organizer can perform this action", 403);
  }
};

const countActiveMembers = (tripId, transaction) =>
  TripMember.count({ where: { tripId, status: "ACTIVE" }, transaction });

/**
 * Organizer-only user search for the invite picker. Matches name or email
 * (case-insensitive, partial), skips people already on the trip or with a
 * pending join request, and flags users who already have a pending
 * invitation. Emails are masked.
 */
const searchInvitableUsers = async ({ tripId, userId, q }) => {
  const trip = await findTripOrThrow(tripId);
  assertOrganizer(trip, userId);

  const keyword = typeof q === "string" ? q.trim() : "";
  const pattern = `%${escapeLike(keyword)}%`;

  const members = await TripMember.findAll({
    where: { tripId, status: "ACTIVE" },
    attributes: ["userId"],
  });
  // People who already asked to join are handled through their join
  // request, so they are not offered as invitees.
  const requesters = await JoinRequest.findAll({
    where: { tripId, status: "PENDING" },
    attributes: ["userId"],
  });
  const excludedIds = [
    ...new Set([
      ...members.map((m) => Number(m.userId)),
      ...requesters.map((r) => Number(r.userId)),
    ]),
  ];

  const users = await User.findAll({
    where: {
      id: { [Op.notIn]: excludedIds.length ? excludedIds : [0] },
      [Op.or]: [
        { name: { [Op.iLike]: pattern } },
        { email: { [Op.iLike]: pattern } },
      ],
    },
    attributes: userAttributes,
    order: [
      ["name", "ASC"],
      ["id", "ASC"],
    ],
    limit: MAX_SEARCH_RESULTS,
  });

  const pending = users.length
    ? await TripInvitation.findAll({
        where: {
          tripId,
          status: "PENDING",
          invitedUserId: users.map((u) => u.id),
        },
        attributes: ["invitedUserId"],
      })
    : [];
  const pendingIds = new Set(pending.map((i) => Number(i.invitedUserId)));

  return users.map((u) => ({
    id: u.id,
    name: u.name,
    emailMasked: maskEmail(u.email),
    avatarUrl: buildAvatarUrl(u.avatarKey || null),
    invitationStatus: pendingIds.has(Number(u.id)) ? "PENDING" : null,
  }));
};

const createInvitation = async ({ tripId, userId, invitedUserId }) => {
  const trip = await findTripOrThrow(tripId);
  assertOrganizer(trip, userId);

  if (Number(invitedUserId) === Number(userId)) {
    throw new AppError("You cannot invite yourself", 409);
  }
  if (trip.status !== "OPEN") {
    throw new AppError(
      "Invitations are only allowed while the trip is OPEN",
      409
    );
  }

  const invitee = await User.findByPk(invitedUserId, {
    attributes: userAttributes,
  });
  if (!invitee) throw new AppError("User not found", 404);

  const memberCount = await countActiveMembers(trip.id);
  if (memberCount >= trip.capacity) {
    throw new AppError("Trip is full", 409);
  }

  const alreadyMember = await TripMember.findOne({
    where: { tripId, userId: invitedUserId, status: "ACTIVE" },
  });
  if (alreadyMember) {
    throw new AppError("User is already a member of this trip", 409);
  }

  const pendingRequest = await JoinRequest.findOne({
    where: { tripId, userId: invitedUserId, status: "PENDING" },
  });
  if (pendingRequest) {
    throw new AppError(
      "This user has already requested to join; review their join request instead",
      409
    );
  }

  const pending = await TripInvitation.findOne({
    where: { tripId, invitedUserId, status: "PENDING" },
  });
  if (pending) {
    throw new AppError("This user already has a pending invitation", 409);
  }

  let invitation;
  try {
    invitation = await TripInvitation.create({
      tripId,
      invitedUserId,
      invitedBy: userId,
      status: "PENDING",
    });
  } catch (error) {
    // Lost a race with the partial unique index.
    if (error && error.name === "SequelizeUniqueConstraintError") {
      throw new AppError("This user already has a pending invitation", 409);
    }
    throw error;
  }

  await invitation.reload({ include: [invitedUserInclude] });
  const dto = toInvitationDto(invitation);
  await enqueueNotification({
    type: "INVITATION_RECEIVED",
    tripId,
    actorUserId: userId,
    meta: { targetUserId: Number(invitedUserId) },
  });
  return dto;
};

const listInvitations = async ({ tripId, userId, status }) => {
  const trip = await findTripOrThrow(tripId);
  assertOrganizer(trip, userId);

  const where = { tripId };
  if (status) where.status = status;

  const rows = await TripInvitation.findAll({
    where,
    include: [invitedUserInclude],
    order: [["createdAt", "DESC"]],
  });
  return rows.map(toInvitationDto);
};

/** The caller's pending invitation to this trip, or null. */
const getMyInvitation = async ({ tripId, userId }) => {
  await findTripOrThrow(tripId);

  const row = await TripInvitation.findOne({
    where: { tripId, invitedUserId: userId, status: "PENDING" },
    include: [invitedUserInclude],
    order: [["createdAt", "DESC"]],
  });
  return row ? toInvitationDto(row) : null;
};

const cancelInvitation = async ({ tripId, invitationId, userId }) => {
  const trip = await findTripOrThrow(tripId);
  assertOrganizer(trip, userId);

  const invitation = await TripInvitation.findOne({
    where: { id: invitationId, tripId },
    include: [invitedUserInclude],
  });
  if (!invitation) throw new AppError("Invitation not found", 404);
  if (invitation.status !== "PENDING") {
    throw new AppError("Invitation is not pending", 409);
  }

  await invitation.update({ status: "CANCELLED", decidedAt: new Date() });
  const dto = toInvitationDto(invitation);
  await enqueueNotification({
    type: "INVITATION_CANCELLED",
    tripId,
    actorUserId: userId,
    meta: { targetUserId: Number(invitation.invitedUserId) },
  });
  return dto;
};

/** Loads a pending invitation addressed to [userId], or throws. */
const findOwnPendingInvitation = async ({
  tripId,
  invitationId,
  userId,
  transaction,
}) => {
  const invitation = await TripInvitation.findOne({
    where: { id: invitationId, tripId, invitedUserId: userId },
    transaction,
    lock: transaction ? transaction.LOCK.UPDATE : undefined,
  });
  if (!invitation) throw new AppError("Invitation not found", 404);
  if (invitation.status !== "PENDING") {
    throw new AppError("Invitation is not pending", 409);
  }
  return invitation;
};

const acceptInvitation = async ({ tripId, invitationId, userId }) => {
  const result = await sequelize.transaction(async (t) => {
    const trip = await Trip.findByPk(tripId, {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    if (!trip) throw new AppError("Trip not found", 404);

    const invitation = await findOwnPendingInvitation({
      tripId,
      invitationId,
      userId,
      transaction: t,
    });

    if (trip.status !== "OPEN") {
      throw new AppError(
        "This trip is no longer open, so the invitation can't be accepted",
        409
      );
    }

    const memberCount = await countActiveMembers(trip.id, t);
    if (memberCount >= trip.capacity) {
      throw new AppError("Trip is full", 409);
    }

    const alreadyMember = await TripMember.findOne({
      where: { tripId, userId, status: "ACTIVE" },
      transaction: t,
    });
    if (alreadyMember) {
      throw new AppError("You are already a member of this trip", 409);
    }

    const now = new Date();
    await TripMember.create(
      {
        tripId,
        userId,
        role: "MEMBER",
        status: "ACTIVE",
        joinedAt: now,
      },
      { transaction: t }
    );

    await invitation.update(
      { status: "ACCEPTED", decidedAt: now },
      { transaction: t }
    );

    // A pending join request for the same trip is now moot.
    await JoinRequest.update(
      { status: "ACCEPTED", decidedAt: now, decidedBy: invitation.invitedBy },
      { where: { tripId, userId, status: "PENDING" }, transaction: t }
    );

    await invitation.reload({
      include: [invitedUserInclude],
      transaction: t,
    });

    const newCount = memberCount + 1;
    return {
      invitation: toInvitationDto(invitation),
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
    type: "INVITATION_ACCEPTED",
    tripId,
    actorUserId: userId,
  });
  return result;
};

const declineInvitation = async ({ tripId, invitationId, userId }) => {
  await findTripOrThrow(tripId);
  const invitation = await findOwnPendingInvitation({
    tripId,
    invitationId,
    userId,
  });

  await invitation.update({ status: "DECLINED", decidedAt: new Date() });
  await invitation.reload({ include: [invitedUserInclude] });
  const dto = toInvitationDto(invitation);
  await enqueueNotification({
    type: "INVITATION_DECLINED",
    tripId,
    actorUserId: userId,
  });
  return dto;
};

module.exports = {
  searchInvitableUsers,
  createInvitation,
  listInvitations,
  getMyInvitation,
  cancelInvitation,
  acceptInvitation,
  declineInvitation,
};
