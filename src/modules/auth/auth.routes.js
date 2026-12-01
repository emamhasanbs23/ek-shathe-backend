const express = require("express");
const validate = require("../../common/validate");
const {
  registerSchema,
  loginSchema,
  refreshSchema,
  logoutSchema,
} = require("./auth.validation");
const authController = require("./auth.controller");
const { authLimiter } = require("../../middlewares/rateLimit.middleware");

const router = express.Router();

router.post(
  "/register",
  authLimiter,
  validate(registerSchema),
  authController.register
);
router.post("/login", authLimiter, validate(loginSchema), authController.login);
router.post(
  "/refresh",
  authLimiter,
  validate(refreshSchema),
  authController.refresh
);
router.post("/logout", validate(logoutSchema), authController.logout);

module.exports = router;
