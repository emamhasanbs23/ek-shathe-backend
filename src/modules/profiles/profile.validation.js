const Joi = require("joi");

const ALLOWED_CONTENT_TYPES = ["image/jpeg", "image/png", "image/webp"];

const updateMeBody = Joi.object({
  name: Joi.string().trim().min(2).max(100).required(),
}).unknown(false);

const uploadUrlBody = Joi.object({
  contentType: Joi.string()
    .valid(...ALLOWED_CONTENT_TYPES)
    .required(),
}).unknown(false);

const confirmAvatarBody = Joi.object({
  objectKey: Joi.string().trim().min(1).max(512).required(),
}).unknown(false);

const userIdParams = Joi.object({
  userId: Joi.number().integer().positive().required(),
});

module.exports = {
  ALLOWED_CONTENT_TYPES,
  updateMeBody,
  uploadUrlBody,
  confirmAvatarBody,
  userIdParams,
};
