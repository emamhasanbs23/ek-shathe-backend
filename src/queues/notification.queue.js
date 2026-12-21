const { Queue } = require("bullmq");
const { redisConnection, queueRedisConnection } = require("./redisConnection");

const QUEUE_NAME = "notifications";

let queue;

const getNotificationQueue = () => {
  if (!queue) {
    queue = new Queue(QUEUE_NAME, {
      connection: queueRedisConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 2000 },
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    });
    queue.on("error", (error) => {
      console.error(
        "Notification queue error:",
        error && error.message ? error.message : error
      );
    });
  }
  return queue;
};

module.exports = {
  QUEUE_NAME,
  redisConnection,
  queueRedisConnection,
  getNotificationQueue,
};
