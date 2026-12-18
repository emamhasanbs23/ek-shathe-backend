const profileService = require("./profile.service");
const { sendSuccess } = require("../../common/response");

const getMe = async (req, res, next) => {
  try {
    const data = await profileService.getMe(req.user.id);
    return sendSuccess(res, data, 200);
  } catch (err) {
    return next(err);
  }
};

const updateMe = async (req, res, next) => {
  try {
    const data = await profileService.updateMe({
      userId: req.user.id,
      name: req.body.name,
    });
    return sendSuccess(res, data, 200, "Profile updated");
  } catch (err) {
    return next(err);
  }
};

const getById = async (req, res, next) => {
  try {
    const data = await profileService.getById(req.params.userId);
    return sendSuccess(res, data, 200);
  } catch (err) {
    return next(err);
  }
};

const createAvatarUploadUrl = async (req, res, next) => {
  try {
    const data = await profileService.createAvatarUploadUrl({
      userId: req.user.id,
      contentType: req.body.contentType,
    });
    return sendSuccess(res, data, 200);
  } catch (err) {
    return next(err);
  }
};

const confirmAvatar = async (req, res, next) => {
  try {
    const data = await profileService.confirmAvatar({
      userId: req.user.id,
      objectKey: req.body.objectKey,
    });
    return sendSuccess(res, data, 200, "Avatar updated");
  } catch (err) {
    return next(err);
  }
};

/** Signed PUT (no JWT) — body is raw image bytes. */
const putAvatarUpload = async (req, res, next) => {
  try {
    await profileService.putAvatarObject({
      objectKey: req.query.objectKey,
      userId: req.query.userId,
      exp: req.query.exp,
      sig: req.query.sig,
      body: req.body,
      contentType: req.headers["content-type"],
    });
    return res.status(200).end();
  } catch (err) {
    return next(err);
  }
};

const getMediaObject = async (req, res, next) => {
  try {
    const objectKey = Array.isArray(req.params.path)
      ? req.params.path.join("/")
      : String(req.params.path || "");
    const file = await profileService.getAvatarObject(objectKey);
    res.setHeader("Content-Type", file.contentType);
    if (file.contentLength != null) {
      res.setHeader("Content-Length", String(file.contentLength));
    }
    res.setHeader("Cache-Control", "public, max-age=86400");
    if (file.body && typeof file.body.pipe === "function") {
      file.body.pipe(res);
      return;
    }
    const bytes = Buffer.from(await file.body.transformToByteArray());
    return res.status(200).send(bytes);
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  getMe,
  updateMe,
  getById,
  createAvatarUploadUrl,
  putAvatarUpload,
  confirmAvatar,
  getMediaObject,
};
