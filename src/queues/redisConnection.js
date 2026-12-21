const env = require("../config/env");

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

module.exports = { redisConnection, queueRedisConnection };
