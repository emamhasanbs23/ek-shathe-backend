const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const env = require("../config/env");

const generateAccessToken = (user) =>
  jwt.sign({ sub: user.id }, env.jwt.accessSecret, {
    expiresIn: env.jwt.accessExpiresIn,
    algorithm: "HS256",
  });

const generateRefreshToken = (user) =>
  jwt.sign(
    { sub: user.id, type: "refresh", jti: crypto.randomUUID() },
    env.jwt.refreshSecret,
    {
      expiresIn: env.jwt.refreshExpiresIn,
      algorithm: "HS256",
    }
  );

const verifyAccessToken = (token) =>
  jwt.verify(token, env.jwt.accessSecret, { algorithms: ["HS256"] });

const verifyRefreshToken = (token) => {
  const decoded = jwt.verify(token, env.jwt.refreshSecret, {
    algorithms: ["HS256"],
  });
  if (decoded.type !== "refresh") {
    const err = new Error("Invalid token type");
    err.name = "JsonWebTokenError";
    throw err;
  }
  return decoded;
};

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
};
