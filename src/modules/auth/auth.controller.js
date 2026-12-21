const authService = require("./auth.service");
const { sendSuccess } = require("../../common/response");

const register = async (req, res, next) => {
  try {
    const data = await authService.register(req.body);
    return sendSuccess(
      res,
      data,
      201,
      "Registered. Check your email for the verification code."
    );
  } catch (err) {
    return next(err);
  }
};

const login = async (req, res, next) => {
  try {
    const data = await authService.login(req.body);
    return sendSuccess(res, data, 200);
  } catch (err) {
    return next(err);
  }
};

const verifyEmail = async (req, res, next) => {
  try {
    const data = await authService.verifyEmail(req.body);
    return sendSuccess(res, data, 200, "Email verified");
  } catch (err) {
    return next(err);
  }
};

const resendVerification = async (req, res, next) => {
  try {
    await authService.resendVerification(req.body);
    return sendSuccess(
      res,
      null,
      200,
      "If this account needs verification, a new code has been sent"
    );
  } catch (err) {
    return next(err);
  }
};

const forgotPassword = async (req, res, next) => {
  try {
    await authService.forgotPassword(req.body);
    return sendSuccess(
      res,
      null,
      200,
      "If an account exists for this email, a reset code has been sent"
    );
  } catch (err) {
    return next(err);
  }
};

const verifyResetCode = async (req, res, next) => {
  try {
    const data = await authService.verifyResetCode(req.body);
    return sendSuccess(res, data, 200, "Code verified");
  } catch (err) {
    return next(err);
  }
};

const resetPassword = async (req, res, next) => {
  try {
    await authService.resetPassword(req.body);
    return sendSuccess(
      res,
      null,
      200,
      "Password updated. Please log in with your new password."
    );
  } catch (err) {
    return next(err);
  }
};

const refresh = async (req, res, next) => {
  try {
    const data = await authService.refresh(req.body);
    return sendSuccess(res, data, 200);
  } catch (err) {
    return next(err);
  }
};

const logout = async (req, res, next) => {
  try {
    await authService.logout(req.body);
    return sendSuccess(res, null, 200, "Logged out");
  } catch (err) {
    return next(err);
  }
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
