require("dotenv").config();

const requiredVariables = [
  "DB_HOST",
  "DB_PORT",
  "DB_NAME",
  "DB_USER",
  "DB_PASSWORD",
  "JWT_ACCESS_SECRET",
  "JWT_REFRESH_SECRET",
];

for (const variable of requiredVariables) {
  if (!process.env[variable]) {
    throw new Error(`Missing required environment variable: ${variable}`);
  }
}

const parseCorsOrigins = (value) => {
  if (!value || typeof value !== "string") return [];
  return value
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
};

const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT) || 5050,
  logLevel: process.env.LOG_LEVEL || "info",
  db: {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    name: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
  },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET,
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || "15m",
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "7d",
  },
  corsOrigins: parseCorsOrigins(process.env.CORS_ORIGINS),
  redisUrl: process.env.REDIS_URL || "redis://localhost:6379",
  // Phone-reachable API origin (ngrok). When set, avatar PUTs go through the API
  // instead of a direct S3/LAN URL the device often cannot open.
  publicApiBaseUrl: (process.env.PUBLIC_API_BASE_URL || "").replace(/\/$/, ""),
  s3: {
    // API → storage (inside Docker: http://host.docker.internal:9000)
    endpoint: process.env.S3_ENDPOINT || "http://localhost:9000",
    // Host embedded in mobile presigned URLs when NOT using PUBLIC_API_BASE_URL
    publicEndpoint:
      process.env.S3_PUBLIC_ENDPOINT ||
      process.env.S3_ENDPOINT ||
      "http://localhost:9000",
    region: process.env.S3_REGION || "us-east-1",
    bucket: process.env.S3_BUCKET || "ek-shathe-avatars",
    forcePathStyle:
      process.env.S3_FORCE_PATH_STYLE === undefined
        ? true
        : process.env.S3_FORCE_PATH_STYLE === "true",
    accessKeyId: process.env.S3_ACCESS_KEY_ID || "S3RVER",
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || "S3RVER",
    // Public read base for avatarUrl (prefer ngrok /media when using PUBLIC_API_BASE_URL)
    cdnBaseUrl: (
      process.env.CDN_BASE_URL || "http://localhost:9000/ek-shathe-avatars"
    ).replace(/\/$/, ""),
    uploadExpiresSeconds: Number(process.env.S3_UPLOAD_EXPIRES_SECONDS) || 300,
  },
};

module.exports = env;
