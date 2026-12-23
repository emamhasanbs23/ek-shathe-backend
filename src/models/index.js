const sequelize = require("../config/database");
const User = require("./user.model");
const RefreshToken = require("./refreshToken.model");
const Trip = require("./trip.model");
const TripMember = require("./tripMember.model");
const JoinRequest = require("./joinRequest.model");
const Expense = require("./expense.model");
const ExpenseParticipant = require("./expenseParticipant.model");
const SettlementSnapshot = require("./settlementSnapshot.model");
const Settlement = require("./settlement.model");
const SettlementPayment = require("./settlementPayment.model");
const Notification = require("./notification.model");
const { OtpCode, OTP_PURPOSES } = require("./otpCode.model");
const TripBookmark = require("./tripBookmark.model");
const TripInvitation = require("./tripInvitation.model");

User.hasMany(RefreshToken, {
  foreignKey: "userId",
  as: "refreshTokens",
  onDelete: "CASCADE",
});
RefreshToken.belongsTo(User, {
  foreignKey: "userId",
  as: "user",
});

Trip.belongsTo(User, { foreignKey: "organizerId", as: "organizer" });
User.hasMany(Trip, { foreignKey: "organizerId", as: "organizedTrips" });

Trip.hasMany(TripMember, { foreignKey: "tripId", as: "members" });
TripMember.belongsTo(Trip, { foreignKey: "tripId", as: "trip" });
User.hasMany(TripMember, { foreignKey: "userId", as: "tripMemberships" });
TripMember.belongsTo(User, { foreignKey: "userId", as: "user" });

Trip.hasMany(JoinRequest, { foreignKey: "tripId", as: "joinRequests" });
JoinRequest.belongsTo(Trip, { foreignKey: "tripId", as: "trip" });
User.hasMany(JoinRequest, { foreignKey: "userId", as: "joinRequests" });
JoinRequest.belongsTo(User, { foreignKey: "userId", as: "user" });

Trip.hasMany(Expense, { foreignKey: "tripId", as: "expenses" });
Expense.belongsTo(Trip, { foreignKey: "tripId", as: "trip" });
Expense.hasMany(ExpenseParticipant, {
  foreignKey: "expenseId",
  as: "participants",
  onDelete: "CASCADE",
});
ExpenseParticipant.belongsTo(Expense, {
  foreignKey: "expenseId",
  as: "expense",
});

Trip.hasMany(SettlementSnapshot, {
  foreignKey: "tripId",
  as: "settlementSnapshots",
});
SettlementSnapshot.belongsTo(Trip, { foreignKey: "tripId", as: "trip" });
SettlementSnapshot.hasMany(Settlement, {
  foreignKey: "snapshotId",
  as: "settlements",
});
Settlement.belongsTo(SettlementSnapshot, {
  foreignKey: "snapshotId",
  as: "snapshot",
});
Settlement.hasOne(SettlementPayment, {
  foreignKey: "settlementId",
  as: "payment",
});
SettlementPayment.belongsTo(Settlement, {
  foreignKey: "settlementId",
  as: "settlement",
});

User.hasMany(Notification, {
  foreignKey: "userId",
  as: "notifications",
  onDelete: "CASCADE",
});
Notification.belongsTo(User, { foreignKey: "userId", as: "user" });
Trip.hasMany(Notification, { foreignKey: "tripId", as: "notifications" });
Notification.belongsTo(Trip, { foreignKey: "tripId", as: "trip" });

User.hasMany(OtpCode, {
  foreignKey: "userId",
  as: "otpCodes",
  onDelete: "CASCADE",
});
OtpCode.belongsTo(User, { foreignKey: "userId", as: "user" });

User.hasMany(TripBookmark, {
  foreignKey: "userId",
  as: "tripBookmarks",
  onDelete: "CASCADE",
});
TripBookmark.belongsTo(User, { foreignKey: "userId", as: "user" });
Trip.hasMany(TripBookmark, {
  foreignKey: "tripId",
  as: "bookmarks",
  onDelete: "CASCADE",
});
TripBookmark.belongsTo(Trip, { foreignKey: "tripId", as: "trip" });

Trip.hasMany(TripInvitation, {
  foreignKey: "tripId",
  as: "invitations",
  onDelete: "CASCADE",
});
TripInvitation.belongsTo(Trip, { foreignKey: "tripId", as: "trip" });
User.hasMany(TripInvitation, {
  foreignKey: "invitedUserId",
  as: "receivedInvitations",
  onDelete: "CASCADE",
});
TripInvitation.belongsTo(User, {
  foreignKey: "invitedUserId",
  as: "invitedUser",
});
TripInvitation.belongsTo(User, { foreignKey: "invitedBy", as: "inviter" });

module.exports = {
  sequelize,
  User,
  RefreshToken,
  Trip,
  TripMember,
  JoinRequest,
  Expense,
  ExpenseParticipant,
  SettlementSnapshot,
  Settlement,
  SettlementPayment,
  Notification,
  OtpCode,
  OTP_PURPOSES,
  TripBookmark,
  TripInvitation,
};
