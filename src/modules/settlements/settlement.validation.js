const Joi = require("joi");

const tripIdParams = Joi.object({
  tripId: Joi.number().integer().positive().required(),
});

const settlementIdParams = Joi.object({
  tripId: Joi.number().integer().positive().required(),
  settlementId: Joi.number().integer().positive().required(),
});

const ALLOWED_PROOF_CONTENT_TYPES = ["image/jpeg", "image/png", "image/webp"];

const proofUploadUrlBody = Joi.object({
  contentType: Joi.string()
    .valid(...ALLOWED_PROOF_CONTENT_TYPES)
    .required(),
}).unknown(false);

const markPaidBody = Joi.object({
  proofObjectKey: Joi.string().trim().min(1).max(512).allow("", null),
}).unknown(false);

module.exports = {
  ALLOWED_PROOF_CONTENT_TYPES,
  tripIdParams,
  settlementIdParams,
  proofUploadUrlBody,
  markPaidBody,
};
