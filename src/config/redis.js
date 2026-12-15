const { createClient } = require("redis");
const env = require("./env");

const redisClient = createClient({
  url: env.redisUrl,
});

redisClient.on("error", (error) => {
  console.error("Redis connection error:", error.message);
});

let ready = false;

const isRedisReady = () => ready && redisClient.isOpen;

const connectRedis = async () => {
  try {
    if (!redisClient.isOpen) {
      await redisClient.connect();
    }
    ready = true;
    console.log("Redis connected successfully");
  } catch (error) {
    ready = false;
    console.error(
      "Redis unavailable; continuing without cache:",
      error.message
    );
  }
};

module.exports = { redisClient, connectRedis, isRedisReady };
