const { rateLimit } = require("express-rate-limit");

const isProduction = process.env.NODE_ENV === "production";

// Production caps stay strict. Outside production (local dev / testing) the
// caps are raised so repeated sign-up and login runs are not throttled.
// Each cap can be overridden with RATE_LIMIT_GENERAL / RATE_LIMIT_AUTH /
// RATE_LIMIT_OTP.
const cap = (envName, productionLimit, developmentLimit) => {
  const fromEnv = Number.parseInt(process.env[envName], 10);
  if (Number.isFinite(fromEnv) && fromEnv > 0) return fromEnv;
  return isProduction ? productionLimit : developmentLimit;
};

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: cap("RATE_LIMIT_GENERAL", 100, 5000),
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests. Please try again later.",
  },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: cap("RATE_LIMIT_AUTH", 200, 5000),
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many attempts. Please try again later.",
  },
});

// Tighter per-IP cap for OTP verify/resend (on top of per-code attempt limits).
const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: cap("RATE_LIMIT_OTP", 15, 1000),
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many verification attempts. Please try again later.",
  },
});

module.exports = { generalLimiter, authLimiter, otpLimiter };
