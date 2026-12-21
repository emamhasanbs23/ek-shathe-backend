const express = require("express");
const validate = require("../../common/validate");
const {
  registerSchema,
  loginSchema,
  verifyEmailSchema,
  resendVerificationSchema,
  forgotPasswordSchema,
  verifyResetCodeSchema,
  resetPasswordSchema,
  refreshSchema,
  logoutSchema,
} = require("./auth.validation");
const authController = require("./auth.controller");
const {
  authLimiter,
  otpLimiter,
} = require("../../middlewares/rateLimit.middleware");

const router = express.Router();

router.post(
  "/register",
  authLimiter,
  validate(registerSchema),
  authController.register
);
router.post("/login", authLimiter, validate(loginSchema), authController.login);
router.post(
  "/verify-email",
  otpLimiter,
  validate(verifyEmailSchema),
  authController.verifyEmail
);
router.post(
  "/resend-verification",
  otpLimiter,
  validate(resendVerificationSchema),
  authController.resendVerification
);
router.post(
  "/forgot-password",
  otpLimiter,
  validate(forgotPasswordSchema),
  authController.forgotPassword
);
router.post(
  "/verify-reset-code",
  otpLimiter,
  validate(verifyResetCodeSchema),
  authController.verifyResetCode
);
router.post(
  "/reset-password",
  authLimiter,
  validate(resetPasswordSchema),
  authController.resetPassword
);
router.post(
  "/refresh",
  authLimiter,
  validate(refreshSchema),
  authController.refresh
);
router.post("/logout", validate(logoutSchema), authController.logout);

module.exports = router;
