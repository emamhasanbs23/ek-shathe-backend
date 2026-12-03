const { getNotificationQueue } = require("./notification.queue");

const ENQUEUE_TIMEOUT_MS = 1500;

/**
 * Soft-fail enqueue after a successful domain write.
 * Never throws and never blocks the HTTP response if Redis is down.
 */
const enqueueNotification = async ({
  type,
  tripId,
  actorUserId,
  meta = {},
}) => {
  let timer;
  try {
    const queue = getNotificationQueue();
    await Promise.race([
      queue.add("create-notifications", {
        type,
        tripId: Number(tripId),
        actorUserId: Number(actorUserId),
        meta,
      }),
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("Enqueue timed out")),
          ENQUEUE_TIMEOUT_MS
        );
      }),
    ]);
  } catch (error) {
    console.error(
      "Failed to enqueue notification job:",
      error && error.message ? error.message : error
    );
  } finally {
    if (timer) clearTimeout(timer);
  }
};

module.exports = { enqueueNotification };
