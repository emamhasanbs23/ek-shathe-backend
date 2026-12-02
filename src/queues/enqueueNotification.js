const { getNotificationQueue } = require("./notification.queue");

/**
 * Soft-fail enqueue after a successful domain write.
 * Never throws — notification delivery must not break the API response.
 */
const enqueueNotification = async ({
  type,
  tripId,
  actorUserId,
  meta = {},
}) => {
  try {
    const queue = getNotificationQueue();
    await queue.add("create-notifications", {
      type,
      tripId: Number(tripId),
      actorUserId: Number(actorUserId),
      meta,
    });
  } catch (error) {
    console.error(
      "Failed to enqueue notification job:",
      error && error.message ? error.message : error
    );
  }
};

module.exports = { enqueueNotification };
