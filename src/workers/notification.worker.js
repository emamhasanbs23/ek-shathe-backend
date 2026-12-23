const { Worker, Queue } = require("bullmq");
const { Op } = require("sequelize");
const {
  Trip,
  TripMember,
  Notification,
  User,
} = require("../models");
const {
  QUEUE_NAME,
  redisConnection,
} = require("../queues/notification.queue");

const tripLabel = (trip) =>
  trip.title || trip.destination || `Trip #${trip.id}`;

const excludeActor = (ids, actorUserId) => {
  const actor = Number(actorUserId);
  return [...new Set(ids.map(Number))].filter((id) => id !== actor);
};

const activeMemberUserIds = async (tripId) => {
  const members = await TripMember.findAll({
    where: { tripId, status: "ACTIVE" },
    attributes: ["userId"],
  });
  return members.map((m) => Number(m.userId));
};

const buildCopy = (type, trip, meta = {}) => {
  const label = tripLabel(trip);
  switch (type) {
    case "JOIN_REQUESTED":
      return {
        title: "New join request",
        body: `${meta.actorName || "Someone"} requested to join ${label}`,
      };
    case "JOIN_ACCEPTED":
      return {
        title: "Join request accepted",
        body: `You were accepted on ${label}`,
      };
    case "JOIN_REJECTED":
      return {
        title: "Join request rejected",
        body: `Your request to join ${label} was rejected`,
      };
    case "INVITATION_RECEIVED":
      return {
        title: "Trip invitation",
        body: `You were invited to join ${label}`,
      };
    case "INVITATION_ACCEPTED":
      return {
        title: "Invitation accepted",
        body: `${meta.actorName || "Someone"} accepted your invitation to ${label}`,
      };
    case "INVITATION_CANCELLED":
      return {
        title: "Invitation withdrawn",
        body: `Your invitation to join ${label} was withdrawn by the organizer`,
      };
    case "INVITATION_DECLINED":
      return {
        title: "Invitation declined",
        body: `${meta.actorName || "Someone"} declined your invitation to ${label}`,
      };
    case "TRIP_STARTED":
      return {
        title: "Trip started",
        body: `${label} is now STARTED`,
      };
    case "TRIP_SETTLING":
      return {
        title: "Settlement started",
        body: `${label} moved to SETTLING`,
      };
    case "TRIP_COMPLETED":
      return {
        title: "Trip completed",
        body: `${label} is COMPLETED`,
      };
    case "EXPENSE_CREATED":
      return {
        title: "New expense",
        body: meta.expenseTitle
          ? `"${meta.expenseTitle}" was added on ${label}`
          : `A new expense was added on ${label}`,
      };
    case "PAYMENT_MARKED_PAID":
      return {
        title: "Payment marked paid",
        body: `A settlement payment on ${label} was marked as paid`,
      };
    case "PAYMENT_CONFIRMED":
      return {
        title: "Payment confirmed",
        body: `A settlement payment on ${label} was confirmed`,
      };
    case "TRIP_STARTING_SOON":
      return {
        title: "Trip starting soon",
        body: `${label} starts within 24 hours`,
      };
    default:
      return {
        title: "Trip update",
        body: `Something changed on ${label}`,
      };
  }
};

const resolveRecipientIds = async ({ type, trip, actorUserId, meta }) => {
  switch (type) {
    case "JOIN_REQUESTED":
      return excludeActor([trip.organizerId], actorUserId);
    case "INVITATION_ACCEPTED":
    case "INVITATION_DECLINED":
      return excludeActor([trip.organizerId], actorUserId);
    case "INVITATION_RECEIVED":
    case "INVITATION_CANCELLED":
    case "JOIN_ACCEPTED":
    case "JOIN_REJECTED":
    case "PAYMENT_MARKED_PAID":
    case "PAYMENT_CONFIRMED":
      if (meta.targetUserId == null) return [];
      return excludeActor([meta.targetUserId], actorUserId);
    case "TRIP_STARTED":
    case "TRIP_SETTLING":
    case "TRIP_COMPLETED":
    case "EXPENSE_CREATED":
    case "TRIP_STARTING_SOON": {
      const members = await activeMemberUserIds(trip.id);
      return excludeActor(members, actorUserId);
    }
    default:
      return [];
  }
};

const processCreateNotifications = async (job) => {
  const { type, tripId, actorUserId, meta = {} } = job.data;
  const trip = await Trip.findByPk(tripId);
  if (!trip) {
    console.warn(`Notification job skipped; trip ${tripId} not found`);
    return;
  }

  const recipientIds = await resolveRecipientIds({
    type,
    trip,
    actorUserId,
    meta,
  });
  if (recipientIds.length === 0) {
    return;
  }

  if (
    (type === "INVITATION_ACCEPTED" || type === "INVITATION_DECLINED") &&
    !meta.actorName
  ) {
    const actor = await User.findByPk(actorUserId, { attributes: ["name"] });
    if (actor) meta.actorName = actor.name;
  }

  const copy = buildCopy(type, trip, meta);
  const now = new Date();
  await Notification.bulkCreate(
    recipientIds.map((userId) => ({
      userId,
      tripId: trip.id,
      type,
      title: copy.title,
      body: copy.body,
      readAt: null,
      createdAt: now,
      updatedAt: now,
    }))
  );
};

const enqueueStartingSoonReminders = async () => {
  const now = new Date();
  const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const trips = await Trip.findAll({
    where: {
      status: "OPEN",
      startDate: { [Op.gte]: now, [Op.lte]: in24h },
    },
    attributes: ["id"],
  });

  if (trips.length === 0) return;

  const queue = new Queue(QUEUE_NAME, { connection: redisConnection() });
  try {
    for (const trip of trips) {
      await queue.add("create-notifications", {
        type: "TRIP_STARTING_SOON",
        tripId: trip.id,
        // No human actor — worker still excludes this id (none match).
        actorUserId: 0,
        meta: {},
      });
    }
    console.log(
      `Enqueued TRIP_STARTING_SOON for ${trips.length} trip(s)`
    );
  } finally {
    await queue.close();
  }
};

const startNotificationWorker = () => {
  const worker = new Worker(
    QUEUE_NAME,
    async (job) => {
      if (job.name === "create-notifications") {
        await processCreateNotifications(job);
        return;
      }
      if (job.name === "trip-starting-soon-cron") {
        await enqueueStartingSoonReminders();
        return;
      }
      console.warn(`Unknown notification job: ${job.name}`);
    },
    { connection: redisConnection() }
  );

  worker.on("failed", (job, err) => {
    console.error(
      `Notification job ${job && job.id} failed:`,
      err && err.message ? err.message : err
    );
  });

  worker.on("completed", (job) => {
    console.log(`Notification job ${job.id} (${job.name}) completed`);
  });

  return worker;
};

const scheduleStartingSoonCron = async () => {
  const queue = new Queue(QUEUE_NAME, { connection: redisConnection() });
  await queue.add(
    "trip-starting-soon-cron",
    {},
    {
      repeat: { pattern: "0 9 * * *" },
      jobId: "trip-starting-soon-daily",
    }
  );
  console.log("Scheduled daily TRIP_STARTING_SOON cron (09:00)");
  return queue;
};

module.exports = {
  startNotificationWorker,
  scheduleStartingSoonCron,
  processCreateNotifications,
  enqueueStartingSoonReminders,
};
