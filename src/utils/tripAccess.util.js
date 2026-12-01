const { Trip, TripMember, SettlementSnapshot } = require("../models");
const AppError = require("../common/AppError");

const getTripOrThrow = async (tripId, options = {}) => {
  const trip = await Trip.findByPk(tripId, options);
  if (!trip) throw new AppError("Trip not found", 404);
  return trip;
};

const assertActiveMember = async (tripId, userId, transaction) => {
  const membership = await TripMember.findOne({
    where: { tripId, userId, status: "ACTIVE" },
    transaction,
  });
  if (!membership) {
    throw new AppError("You are not an active member of this trip", 403);
  }
  return membership;
};

const assertTripStarted = (trip) => {
  if (trip.status !== "STARTED") {
    throw new AppError(
      "Expenses are only allowed while the trip is STARTED",
      409
    );
  }
};

const assertLedgerUnlocked = async (tripId, transaction) => {
  const snapshot = await SettlementSnapshot.findOne({
    where: { tripId, status: "ACTIVE" },
    transaction,
  });
  if (snapshot) {
    throw new AppError("Trip ledger is locked after settlement", 409);
  }
};

const assertCreatorOrOrganizer = (expense, trip, userId) => {
  const uid = Number(userId);
  if (Number(expense.createdBy) === uid || Number(trip.organizerId) === uid) {
    return;
  }
  throw new AppError(
    "Only the expense creator or trip organizer can perform this action",
    403
  );
};

const assertActiveMembers = async (tripId, userIds, transaction) => {
  const ids = [...new Set(userIds.map(Number))];
  await Promise.all(
    ids.map((userId) => assertActiveMember(tripId, userId, transaction))
  );
};

module.exports = {
  getTripOrThrow,
  assertActiveMember,
  assertActiveMembers,
  assertTripStarted,
  assertLedgerUnlocked,
  assertCreatorOrOrganizer,
};
