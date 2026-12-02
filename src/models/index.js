const sequelize = require("../config/database");
const User = require("./user.model");
const RefreshToken = require("./refreshToken.model");
const Trip = require("./trip.model");
const TripMember = require("./tripMember.model");
const JoinRequest = require("./joinRequest.model");
const Expense = require("./expense.model");
const ExpenseParticipant = require("./expenseParticipant.model");
const ExpenseAdjustment = require("./expenseAdjustment.model");
const SettlementSnapshot = require("./settlementSnapshot.model");
const Settlement = require("./settlement.model");
const SettlementPayment = require("./settlementPayment.model");
const Notification = require("./notification.model");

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
Expense.hasMany(ExpenseAdjustment, {
  foreignKey: "expenseId",
  as: "adjustments",
});
ExpenseAdjustment.belongsTo(Expense, {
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

module.exports = {
  sequelize,
  User,
  RefreshToken,
  Trip,
  TripMember,
  JoinRequest,
  Expense,
  ExpenseParticipant,
  ExpenseAdjustment,
  SettlementSnapshot,
  Settlement,
  SettlementPayment,
  Notification,
};
