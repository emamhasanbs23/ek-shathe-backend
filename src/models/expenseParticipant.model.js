const { Model, DataTypes } = require("sequelize");
const sequelize = require("../config/database");

class ExpenseParticipant extends Model {}

ExpenseParticipant.init(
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
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "user_id",
    },
    shareAmount: {
      type: DataTypes.BIGINT,
      allowNull: false,
      field: "share_amount",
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
    tableName: "expense_participants",
    modelName: "ExpenseParticipant",
    indexes: [{ unique: true, fields: ["expense_id", "user_id"] }],
  }
);

module.exports = ExpenseParticipant;
