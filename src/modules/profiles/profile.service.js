const crypto = require("crypto");
const {
  PutObjectCommand,
  HeadObjectCommand,
  GetObjectCommand,
} = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
const { User } = require("../../models");
const AppError = require("../../common/AppError");
const env = require("../../config/env");
const {
  getS3Client,
  getS3PublicClient,
  getS3Config,
  buildAvatarUrl,
} = require("../../config/s3");
const { ALLOWED_CONTENT_TYPES } = require("./profile.validation");

const EXT_BY_TYPE = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const toProfileDto = (user) => {
  const plain = typeof user.toJSON === "function" ? user.toJSON() : user;
  return {
    id: plain.id,
    name: plain.name,
    email: plain.email,
    avatarUrl: buildAvatarUrl(plain.avatarKey),
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
};

const getMe = async (userId) => {
  const user = await User.findByPk(userId);
  if (!user) {
    throw new AppError("User not found", 404);
  }
  return toProfileDto(user);
};

const updateMe = async ({ userId, name }) => {
  const user = await User.findByPk(userId);
  if (!user) {
    throw new AppError("User not found", 404);
  }
  await user.update({ name });
  return toProfileDto(user);
};

const getById = async (userId) => {
  const user = await User.findByPk(userId);
  if (!user) {
    throw new AppError("User not found", 404);
  }
  return toProfileDto(user);
};

const signAvatarUpload = ({ objectKey, userId, exp }) => {
  const payload = `${objectKey}.${userId}.${exp}`;
  return crypto
    .createHmac("sha256", env.jwt.accessSecret)
    .update(payload)
    .digest("hex");
};

const verifyAvatarUploadSig = ({ objectKey, userId, exp, sig }) => {
  if (!objectKey || !userId || !exp || !sig) return false;
  const expected = signAvatarUpload({
    objectKey,
    userId: Number(userId),
    exp: Number(exp),
  });
  try {
    return crypto.timingSafeEqual(
      Buffer.from(String(sig)),
      Buffer.from(expected)
    );
  } catch {
    return false;
  }
};

const createAvatarUploadUrl = async ({ userId, contentType }) => {
  if (!ALLOWED_CONTENT_TYPES.includes(contentType)) {
    throw new AppError("Unsupported content type", 400);
  }

  const cfg = getS3Config();
  const ext = EXT_BY_TYPE[contentType];
  const objectKey = `avatars/${userId}/${crypto.randomUUID()}.${ext}`;
  const expiresIn = cfg.uploadExpiresSeconds;

  try {
    let uploadUrl;

    if (env.publicApiBaseUrl) {
      // Phone/ngrok path: PUT goes to API, API writes to S3 (s3rver stays on Mac).
      const exp = Math.floor(Date.now() / 1000) + expiresIn;
      const sig = signAvatarUpload({ objectKey, userId, exp });
      const q = new URLSearchParams({
        objectKey,
        userId: String(userId),
        exp: String(exp),
        sig,
      });
      uploadUrl = `${env.publicApiBaseUrl}/api/v1/profiles/me/avatar/upload?${q}`;
    } else {
      const command = new PutObjectCommand({
        Bucket: cfg.bucket,
        Key: objectKey,
        ContentType: contentType,
      });
      uploadUrl = await getSignedUrl(getS3PublicClient(), command, {
        expiresIn,
      });
    }

    return {
      uploadUrl,
      objectKey,
      publicUrl: buildAvatarUrl(objectKey),
      expiresIn,
    };
  } catch (error) {
    console.error(
      "Failed to create avatar upload URL:",
      error && error.message ? error.message : error
    );
    throw new AppError("Avatar storage unavailable", 503);
  }
};

const assertObjectKeyOwnedByUser = (objectKey, userId) => {
  const prefix = `avatars/${userId}/`;
  if (!objectKey.startsWith(prefix) || objectKey.includes("..")) {
    throw new AppError("Invalid avatar object key", 400);
  }
};

const putAvatarObject = async ({
  objectKey,
  userId,
  exp,
  sig,
  body,
  contentType,
}) => {
  if (!verifyAvatarUploadSig({ objectKey, userId, exp, sig })) {
    throw new AppError("Invalid upload signature", 403);
  }
  if (Number(exp) < Math.floor(Date.now() / 1000)) {
    throw new AppError("Upload URL expired", 403);
  }
  assertObjectKeyOwnedByUser(objectKey, Number(userId));
  if (!ALLOWED_CONTENT_TYPES.includes(contentType)) {
    throw new AppError("Unsupported content type", 400);
  }
  if (!body || !Buffer.isBuffer(body) || body.length === 0) {
    throw new AppError("Empty upload body", 400);
  }
  if (body.length > 5 * 1024 * 1024) {
    throw new AppError("Avatar too large (max 5MB)", 413);
  }

  const cfg = getS3Config();
  try {
    await getS3Client().send(
      new PutObjectCommand({
        Bucket: cfg.bucket,
        Key: objectKey,
        Body: body,
        ContentType: contentType,
      })
    );
  } catch (error) {
    console.error(
      "Failed to store avatar object:",
      error && error.message ? error.message : error
    );
    throw new AppError("Avatar storage unavailable", 503);
  }
};

const confirmAvatar = async ({ userId, objectKey }) => {
  assertObjectKeyOwnedByUser(objectKey, userId);

  const user = await User.findByPk(userId);
  if (!user) {
    throw new AppError("User not found", 404);
  }

  const cfg = getS3Config();
  try {
    await getS3Client().send(
      new HeadObjectCommand({
        Bucket: cfg.bucket,
        Key: objectKey,
      })
    );
  } catch (error) {
    const status = error && (error.$metadata || {}).httpStatusCode;
    if (status === 404 || (error && error.name === "NotFound")) {
      throw new AppError("Uploaded avatar not found in storage", 400);
    }
    console.error(
      "Failed to confirm avatar object:",
      error && error.message ? error.message : error
    );
    throw new AppError("Avatar storage unavailable", 503);
  }

  await user.update({ avatarKey: objectKey });
  return toProfileDto(user);
};

/** Stream an object for CDN_BASE_URL=/media/... (ngrok-friendly reads). */
const getAvatarObject = async (objectKey) => {
  if (
    !objectKey ||
    objectKey.includes("..") ||
    !(
      objectKey.startsWith("avatars/") ||
      objectKey.startsWith("receipts/") ||
      objectKey.startsWith("proofs/")
    )
  ) {
    throw new AppError("Not found", 404);
  }
  const cfg = getS3Config();
  try {
    const result = await getS3Client().send(
      new GetObjectCommand({
        Bucket: cfg.bucket,
        Key: objectKey,
      })
    );
    return {
      body: result.Body,
      contentType: result.ContentType || "application/octet-stream",
      contentLength: result.ContentLength,
    };
  } catch (error) {
    const status = error && (error.$metadata || {}).httpStatusCode;
    if (status === 404 || (error && error.name === "NotFound")) {
      throw new AppError("Not found", 404);
    }
    console.error(
      "Failed to read avatar object:",
      error && error.message ? error.message : error
    );
    throw new AppError("Avatar storage unavailable", 503);
  }
};

module.exports = {
  getMe,
  updateMe,
  getById,
  createAvatarUploadUrl,
  putAvatarObject,
  confirmAvatar,
  getAvatarObject,
  toProfileDto,
};
