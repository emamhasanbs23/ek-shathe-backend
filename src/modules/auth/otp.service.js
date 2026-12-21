const crypto = require("crypto");
const env = require("../../config/env");
const sequelize = require("../../config/database");
const { User, OtpCode, OTP_PURPOSES } = require("../../models");
const AppError = require("../../common/AppError");
const { enqueueOtpEmail } = require("../../queues/email.queue");

const generateCode = () =>
  crypto
    .randomInt(0, 10 ** env.otp.length)
    .toString()
    .padStart(env.otp.length, "0");

// Bound to user + purpose so a hash can't be replayed elsewhere.
const hashCode = (userId, purpose, code) =>
  crypto
    .createHmac("sha256", env.otp.secret)
    .update(`${userId}:${purpose}:${code}`)
    .digest("hex");

const codesMatch = (record, code) => {
  const a = Buffer.from(record.codeHash, "hex");
  const b = Buffer.from(hashCode(record.userId, record.purpose, code), "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

const invalidCodeError = () =>
  new AppError("Invalid or expired verification code", 400, "INVALID_OTP");

/**
 * Creates (or replaces) the user's code for [purpose] and queues the email.
 * Returns whether the email job was queued.
 */
const issueCode = async (user, purpose) => {
  const code = generateCode();
  const now = new Date();
  const values = {
    codeHash: hashCode(user.id, purpose, code),
    expiresAt: new Date(now.getTime() + env.otp.ttlMinutes * 60 * 1000),
    attempts: 0,
    lastSentAt: now,
  };

  const existing = await OtpCode.findOne({
    where: { userId: user.id, purpose },
  });
  if (existing) {
    await existing.update(values);
  } else {
    await OtpCode.create({ userId: user.id, purpose, ...values });
  }

  return enqueueOtpEmail({
    to: user.email,
    name: user.name,
    code,
    ttlMinutes: env.otp.ttlMinutes,
    purpose,
  });
};

/**
 * Sends a new code unless one went out within the cooldown.
 * Throws 429 OTP_COOLDOWN, or 503 EMAIL_UNAVAILABLE if Redis is down.
 */
const sendCodeWithCooldown = async (user, purpose) => {
  const existing = await OtpCode.findOne({
    where: { userId: user.id, purpose },
  });
  if (existing) {
    const elapsedMs = Date.now() - existing.lastSentAt.getTime();
    const cooldownMs = env.otp.resendCooldownSeconds * 1000;
    if (elapsedMs < cooldownMs) {
      const wait = Math.ceil((cooldownMs - elapsedMs) / 1000);
      throw new AppError(
        `Please wait ${wait}s before requesting another code`,
        429,
        "OTP_COOLDOWN"
      );
    }
  }

  const queued = await issueCode(user, purpose);
  if (!queued) {
    throw new AppError(
      "Could not send the email right now. Try again shortly.",
      503,
      "EMAIL_UNAVAILABLE"
    );
  }
};

/**
 * Checks [code] for [purpose] and deletes it on success. A correct code
 * proves the user owns the email, so the account is marked verified too.
 * [precheck] may return an AppError to reject the user before the code is
 * checked. The row lock stops parallel guesses from sharing one attempt count.
 */
const consumeCode = async ({ email, code, purpose, precheck }) => {
  const outcome = await sequelize.transaction(async (transaction) => {
    const user = await User.findOne({ where: { email }, transaction });
    if (!user) return { error: invalidCodeError() };
    const rejection = precheck && precheck(user);
    if (rejection) return { error: rejection };

    const record = await OtpCode.findOne({
      where: { userId: user.id, purpose },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!record || record.expiresAt.getTime() <= Date.now()) {
      return { error: invalidCodeError() };
    }
    if (record.attempts >= env.otp.maxAttempts) {
      return {
        error: new AppError(
          "Too many wrong attempts. Request a new code.",
          400,
          "OTP_ATTEMPTS_EXCEEDED"
        ),
      };
    }

    if (!codesMatch(record, code)) {
      // Committed (not rolled back) so the failed attempt counts.
      record.attempts += 1;
      await record.save({ transaction });
      return { error: invalidCodeError() };
    }

    if (!user.emailVerifiedAt) {
      user.emailVerifiedAt = new Date();
      await user.save({ transaction });
    }
    await record.destroy({ transaction });
    return { user };
  });

  if (outcome.error) throw outcome.error;
  return outcome.user;
};

// --- Signup email verification ---

const issueVerificationCode = (user) =>
  issueCode(user, OTP_PURPOSES.VERIFY_EMAIL);

/**
 * Resend for an unverified account. Unknown or already-verified emails get
 * the same quiet success so this endpoint can't be used to probe accounts.
 */
const resendVerificationCode = async (email) => {
  const user = await User.findOne({ where: { email } });
  if (!user || user.emailVerifiedAt) return;
  await sendCodeWithCooldown(user, OTP_PURPOSES.VERIFY_EMAIL);
};

const verifyEmailCode = (email, code) =>
  consumeCode({
    email,
    code,
    purpose: OTP_PURPOSES.VERIFY_EMAIL,
    precheck: (user) =>
      user.emailVerifiedAt
        ? new AppError(
            "Email is already verified. Please log in.",
            409,
            "EMAIL_ALREADY_VERIFIED"
          )
        : null,
  });

// --- Password reset ---

/** Unknown emails get the same quiet success (no account probing). */
const sendPasswordResetCode = async (email) => {
  const user = await User.findOne({ where: { email } });
  if (!user) return;
  await sendCodeWithCooldown(user, OTP_PURPOSES.RESET_PASSWORD);
};

const verifyPasswordResetCode = (email, code) =>
  consumeCode({ email, code, purpose: OTP_PURPOSES.RESET_PASSWORD });

module.exports = {
  issueVerificationCode,
  resendVerificationCode,
  verifyEmailCode,
  sendPasswordResetCode,
  verifyPasswordResetCode,
};
