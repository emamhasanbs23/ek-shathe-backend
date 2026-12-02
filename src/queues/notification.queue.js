const { Queue } = require("bullmq");

const QUEUE_NAME = "notifications";

const redisConnection = () => {
  const url = new URL(process.env.REDIS_URL || "redis://localhost:6379");
  return {
    host: url.hostname || "localhost",
    port: Number(url.port) || 6379,
    maxRetriesPerRequest: null,
  };
};

let queue;

const getNotificationQueue = () => {
  if (!queue) {
    queue = new Queue(QUEUE_NAME, {
      connection: redisConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 2000 },
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    });
  }
  return queue;
};

module.exports = {
  QUEUE_NAME,
  redisConnection,
  getNotificationQueue,
};
