const Joi = require("joi");

const registerSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).required(),
  email: Joi.string().trim().email().max(255).required(),
  password: Joi.string().min(8).max(72).required(),
});

const loginSchema = Joi.object({
  email: Joi.string().trim().email().required(),
  password: Joi.string().required(),
});

const verifyEmailSchema = Joi.object({
  email: Joi.string().trim().email().required(),
  code: Joi.string()
    .trim()
    .pattern(/^\d{6}$/)
    .required()
    .messages({ "string.pattern.base": "Code must be 6 digits" }),
});

const resendVerificationSchema = Joi.object({
  email: Joi.string().trim().email().required(),
});

const forgotPasswordSchema = resendVerificationSchema;

const verifyResetCodeSchema = verifyEmailSchema;

const resetPasswordSchema = Joi.object({
  resetToken: Joi.string().required(),
  password: Joi.string().min(8).max(72).required(),
});

const refreshSchema = Joi.object({
  refreshToken: Joi.string().required(),
});

const logoutSchema = Joi.object({
  refreshToken: Joi.string().required(),
});

module.exports = {
  registerSchema,
  loginSchema,
  verifyEmailSchema,
  resendVerificationSchema,
  forgotPasswordSchema,
  verifyResetCodeSchema,
  resetPasswordSchema,
  refreshSchema,
  logoutSchema,
};
