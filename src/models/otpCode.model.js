const { Model, DataTypes } = require("sequelize");
const sequelize = require("../config/database");

const OTP_PURPOSES = Object.freeze({
  VERIFY_EMAIL: "VERIFY_EMAIL",
  RESET_PASSWORD: "RESET_PASSWORD",
});

/** Hashed one-time code. At most one row per user per purpose. */
class OtpCode extends Model {}

OtpCode.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "user_id",
    },
    purpose: {
      type: DataTypes.STRING(30),
      allowNull: false,
      validate: { isIn: [Object.values(OTP_PURPOSES)] },
    },
    codeHash: {
      type: DataTypes.STRING(64),
      allowNull: false,
      field: "code_hash",
    },
    expiresAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: "expires_at",
    },
    attempts: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    lastSentAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: "last_sent_at",
    },
  },
  {
    sequelize,
    tableName: "otp_codes",
    modelName: "OtpCode",
    underscored: true,
    indexes: [{ unique: true, fields: ["user_id", "purpose"] }],
  }
);

module.exports = { OtpCode, OTP_PURPOSES };
