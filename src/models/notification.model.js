const { Model, DataTypes } = require("sequelize");
const sequelize = require("../config/database");

class Notification extends Model {}

Notification.init(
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
    tripId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "trip_id",
    },
    type: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    title: {
      type: DataTypes.STRING(200),
      allowNull: false,
    },
    body: {
      type: DataTypes.STRING(500),
      allowNull: false,
    },
    readAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: "read_at",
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
    tableName: "notifications",
    modelName: "Notification",
    indexes: [
      // createdAt has no snake_case field mapping (same as other models).
      { fields: ["user_id", "createdAt"] },
      { fields: ["user_id", "read_at"] },
    ],
  }
);

module.exports = Notification;
