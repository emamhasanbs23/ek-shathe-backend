const { Model, DataTypes } = require("sequelize");
const sequelize = require("../config/database");

class SettlementPayment extends Model {}

SettlementPayment.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    settlementId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      unique: true,
      field: "settlement_id",
    },
    amount: {
      type: DataTypes.BIGINT,
      allowNull: false,
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: "PENDING",
    },
    markedPaidAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: "marked_paid_at",
    },
    proofKey: {
      type: DataTypes.STRING(512),
      allowNull: true,
      unique: true,
      field: "proof_key",
    },
    confirmedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: "confirmed_at",
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    updatedAt: {
      type: DataTypes.DATE,
      allowNull: false,
    },
  },
  {
    sequelize,
    tableName: "settlement_payments",
    modelName: "SettlementPayment",
  }
);

module.exports = SettlementPayment;
