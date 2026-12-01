const { redisClient, isRedisReady } = require("../config/redis");

const TRIP_TTL_SECONDS = 300;
const DISCOVER_TTL_SECONDS = 60;

const tripKey = (tripId) => `trip:${tripId}`;
const DISCOVER_KEY = "trips:discover:open";

const cacheGet = async (key) => {
  if (!isRedisReady()) return null;
  try {
    const value = await redisClient.get(key);
    if (value == null) return null;
    return JSON.parse(value);
  } catch (error) {
    console.error("Redis read failed:", error.message);
    return null;
  }
};

const cacheSet = async (key, value, ttlSeconds) => {
  if (!isRedisReady()) return;
  try {
    await redisClient.set(key, JSON.stringify(value), { EX: ttlSeconds });
  } catch (error) {
    console.error("Redis write failed:", error.message);
  }
};

const cacheDel = async (...keys) => {
  if (!isRedisReady() || keys.length === 0) return;
  try {
    await redisClient.del(keys);
  } catch (error) {
    console.error("Redis delete failed:", error.message);
  }
};

const invalidateTripCaches = async (tripId) => {
  const keys = [DISCOVER_KEY];
  if (tripId != null) keys.unshift(tripKey(tripId));
  await cacheDel(...keys);
};

module.exports = {
  TRIP_TTL_SECONDS,
  DISCOVER_TTL_SECONDS,
  tripKey,
  DISCOVER_KEY,
  cacheGet,
  cacheSet,
  cacheDel,
  invalidateTripCaches,
};
