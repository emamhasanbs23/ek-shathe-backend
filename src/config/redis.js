const { createClient } = require("redis");

const redisClient = createClient({
  url: process.env.REDIS_URL || "redis://localhost:6379",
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
