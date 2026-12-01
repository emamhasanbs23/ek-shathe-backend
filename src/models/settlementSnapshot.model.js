const { Model, DataTypes } = require("sequelize");
const sequelize = require("../config/database");

class SettlementSnapshot extends Model {}

SettlementSnapshot.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    tripId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "trip_id",
    },
    generatedBy: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "generated_by",
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: "ACTIVE",
    },
    balancesJson: {
      type: DataTypes.TEXT,
      allowNull: false,
      field: "balances_json",
    },
    generatedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: "generated_at",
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
    tableName: "settlement_snapshots",
    modelName: "SettlementSnapshot",
  }
);

module.exports = SettlementSnapshot;
