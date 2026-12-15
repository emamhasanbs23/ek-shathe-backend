const { Queue } = require("bullmq");
const env = require("../config/env");

const QUEUE_NAME = "notifications";

const parseRedisUrl = () => {
  const url = new URL(env.redisUrl);
  return {
    host: url.hostname || "localhost",
    port: Number(url.port) || 6379,
  };
};

// Worker needs maxRetriesPerRequest: null so blocking commands wait on reconnect.
const redisConnection = () => ({
  ...parseRedisUrl(),
  maxRetriesPerRequest: null,
});

// Producer (API) must fail fast when Redis is down so HTTP requests never hang.
const queueRedisConnection = () => ({
  ...parseRedisUrl(),
  maxRetriesPerRequest: 1,
  enableOfflineQueue: false,
  connectTimeout: 2000,
});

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
