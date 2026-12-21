const { getNotificationQueue } = require("./notification.queue");
const { addJobWithTimeout } = require("./addJobWithTimeout");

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
  try {
    await addJobWithTimeout(getNotificationQueue(), "create-notifications", {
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
