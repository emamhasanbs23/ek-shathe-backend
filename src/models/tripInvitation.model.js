const { Model, DataTypes } = require("sequelize");
const sequelize = require("../config/database");

/**
 * An organizer's invitation for a user to join a trip.
 * status: PENDING | ACCEPTED | DECLINED | CANCELLED
 */
class TripInvitation extends Model {}

TripInvitation.init(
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
    invitedUserId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "invited_user_id",
    },
    invitedBy: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "invited_by",
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: "PENDING",
    },
    decidedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: "decided_at",
    },
  },
  {
    sequelize,
    tableName: "trip_invitations",
    modelName: "TripInvitation",
    underscored: true,
  }
);

module.exports = TripInvitation;
