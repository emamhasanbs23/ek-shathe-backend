const { Model, DataTypes } = require("sequelize");
const sequelize = require("../config/database");

class ExpenseAdjustment extends Model {}

ExpenseAdjustment.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    expenseId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "expense_id",
    },
    tripId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "trip_id",
    },
    createdBy: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "created_by",
    },
    amount: {
      type: DataTypes.BIGINT,
      allowNull: false,
    },
    reason: {
      type: DataTypes.STRING(500),
      allowNull: false,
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
    tableName: "expense_adjustments",
    modelName: "ExpenseAdjustment",
  }
);

module.exports = ExpenseAdjustment;
