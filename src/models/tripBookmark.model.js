const { Model, DataTypes } = require("sequelize");
const sequelize = require("../config/database");

/** A trip a user saved for later. Unique per (user, trip). */
class TripBookmark extends Model {}

TripBookmark.init(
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
  },
  {
    sequelize,
    tableName: "trip_bookmarks",
    modelName: "TripBookmark",
    underscored: true,
    indexes: [{ unique: true, fields: ["user_id", "trip_id"] }],
  }
);

module.exports = TripBookmark;
