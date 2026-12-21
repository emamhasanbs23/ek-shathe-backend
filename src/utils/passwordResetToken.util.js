const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const env = require("../config/env");

const AUDIENCE = "password-reset";

// Separate key derived from the OTP secret. OTP_SECRET may fall back to
// JWT_ACCESS_SECRET, and access tokens are verified without an audience, so
// signing with the raw secret would let a reset token pass as an access token.
const signingKey = crypto
  .createHmac("sha256", env.otp.secret)
  .update("password-reset-token")
  .digest();

// Ties a token to the password it was issued for: once the password
// changes, the fingerprint no longer matches, so each token works once.
const passwordFingerprint = (passwordHash) =>
  crypto.createHash("sha256").update(passwordHash).digest("hex").slice(0, 32);

const generatePasswordResetToken = (user) =>
  jwt.sign(
    { sub: user.id, pwf: passwordFingerprint(user.passwordHash) },
    signingKey,
    {
      audience: AUDIENCE,
      expiresIn: `${env.otp.resetTokenTtlMinutes}m`,
      algorithm: "HS256",
    }
  );

/** Returns the decoded payload, or throws if invalid/expired. */
const verifyPasswordResetToken = (token) =>
  jwt.verify(token, signingKey, {
    audience: AUDIENCE,
    algorithms: ["HS256"],
  });

module.exports = {
  generatePasswordResetToken,
  verifyPasswordResetToken,
  passwordFingerprint,
};
