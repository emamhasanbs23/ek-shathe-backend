const jwt = require("jsonwebtoken");
const { User, RefreshToken } = require("../../models");
const AppError = require("../../common/AppError");
const { hashPassword, comparePassword } = require("../../utils/password.util");
const {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
} = require("../../utils/jwt.util");
const { hashToken } = require("../../utils/tokenHash.util");
const otp = require("./otp.service");
const {
  generatePasswordResetToken,
  verifyPasswordResetToken,
  passwordFingerprint,
} = require("../../utils/passwordResetToken.util");

const normalizeEmail = (email) => email.trim().toLowerCase();

const toPublicUser = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  emailVerified: Boolean(user.emailVerifiedAt),
});

const persistRefreshToken = async (user, refreshToken) => {
  const decoded = jwt.decode(refreshToken);
  await RefreshToken.create({
    userId: user.id,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(decoded.exp * 1000),
  });
};

const issueTokenPair = async (user) => {
  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user);
  await persistRefreshToken(user, refreshToken);
  return {
    accessToken,
    refreshToken,
  };
};

const register = async ({ name, email, password }) => {
  const normalizedEmail = normalizeEmail(email);
  const existing = await User.findOne({ where: { email: normalizedEmail } });
  if (existing) {
    throw new AppError("Email already registered", 409);
  }

  const passwordHash = await hashPassword(password);
  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
  });

  // A failed enqueue doesn't undo signup: the app can call resend.
  const emailSent = await otp.issueVerificationCode(user);

  return { user: toPublicUser(user), verificationRequired: true, emailSent };
};

const login = async ({ email, password }) => {
  const normalizedEmail = normalizeEmail(email);
  const user = await User.findOne({ where: { email: normalizedEmail } });
  if (!user) {
    throw new AppError("Invalid email or password", 401);
  }

  const ok = await comparePassword(password, user.passwordHash);
  if (!ok) {
    throw new AppError("Invalid email or password", 401);
  }

  // Checked after the password so this can't reveal account state to guessers.
  if (!user.emailVerifiedAt) {
    throw new AppError(
      "Please verify your email before logging in",
      403,
      "EMAIL_NOT_VERIFIED"
    );
  }

  return issueTokenPair(user);
};

const verifyEmail = async ({ email, code }) => {
  const user = await otp.verifyEmailCode(normalizeEmail(email), code);
  const tokens = await issueTokenPair(user);
  return { user: toPublicUser(user), ...tokens };
};

const resendVerification = async ({ email }) => {
  await otp.resendVerificationCode(normalizeEmail(email));
  return null;
};

const forgotPassword = async ({ email }) => {
  await otp.sendPasswordResetCode(normalizeEmail(email));
  return null;
};

/** Exchanges a correct reset code for a short-lived reset token. */
const verifyResetCode = async ({ email, code }) => {
  const user = await otp.verifyPasswordResetCode(normalizeEmail(email), code);
  return { resetToken: generatePasswordResetToken(user) };
};

const invalidResetTokenError = () =>
  new AppError(
    "This reset link has expired. Request a new code.",
    400,
    "INVALID_RESET_TOKEN"
  );

/** Sets the new password and signs the user out everywhere. */
const resetPassword = async ({ resetToken, password }) => {
  let decoded;
  try {
    decoded = verifyPasswordResetToken(resetToken);
  } catch {
    throw invalidResetTokenError();
  }

  const user = await User.findByPk(decoded.sub);
  // Fingerprint mismatch: the password already changed, so the token is spent.
  if (!user || decoded.pwf !== passwordFingerprint(user.passwordHash)) {
    throw invalidResetTokenError();
  }

  user.passwordHash = await hashPassword(password);
  await user.save();
  await RefreshToken.update(
    { revokedAt: new Date() },
    { where: { userId: user.id, revokedAt: null } }
  );
  return null;
};

const refresh = async ({ refreshToken }) => {
  let decoded;
  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch {
    throw new AppError("Invalid or expired refresh token", 401);
  }

  const tokenHash = hashToken(refreshToken);
  const stored = await RefreshToken.findOne({ where: { tokenHash } });

  if (!stored) {
    throw new AppError("Invalid or expired refresh token", 401);
  }

  if (stored.revokedAt) {
    await RefreshToken.update(
      { revokedAt: new Date() },
      { where: { userId: stored.userId, revokedAt: null } }
    );
    throw new AppError("Invalid or expired refresh token", 401);
  }

  if (stored.expiresAt.getTime() <= Date.now()) {
    throw new AppError("Invalid or expired refresh token", 401);
  }

  const user = await User.findByPk(decoded.sub);
  if (!user || user.id !== stored.userId) {
    throw new AppError("Invalid or expired refresh token", 401);
  }

  stored.revokedAt = new Date();
  await stored.save();

  return issueTokenPair(user);
};

const logout = async ({ refreshToken }) => {
  const tokenHash = hashToken(refreshToken);
  const stored = await RefreshToken.findOne({ where: { tokenHash } });
  if (stored && !stored.revokedAt) {
    stored.revokedAt = new Date();
    await stored.save();
  }
  return null;
};

module.exports = {
  register,
  login,
  verifyEmail,
  resendVerification,
  forgotPassword,
  verifyResetCode,
  resetPassword,
  refresh,
  logout,
};
