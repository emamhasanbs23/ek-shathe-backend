const { Model, DataTypes } = require("sequelize");
const sequelize = require("../config/database");

class Settlement extends Model {}

Settlement.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    snapshotId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "snapshot_id",
    },
    tripId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "trip_id",
    },
    fromUserId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "from_user_id",
    },
    toUserId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "to_user_id",
    },
    amount: {
      type: DataTypes.BIGINT,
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
    tableName: "settlements",
    modelName: "Settlement",
  }
);

module.exports = Settlement;
