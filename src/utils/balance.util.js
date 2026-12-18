const {
  Expense,
  ExpenseParticipant,
  TripMember,
} = require("../models");
const { toAmountString } = require("./money.util");

const computeTripBalances = async (tripId, transaction) => {
  const members = await TripMember.findAll({
    where: { tripId, status: "ACTIVE" },
    transaction,
  });

  const paid = new Map();
  const owed = new Map();
  for (const member of members) {
    paid.set(Number(member.userId), 0n);
    owed.set(Number(member.userId), 0n);
  }

  const ensureUser = (userId) => {
    const id = Number(userId);
    if (!paid.has(id)) paid.set(id, 0n);
    if (!owed.has(id)) owed.set(id, 0n);
    return id;
  };

  const expenses = await Expense.findAll({
    where: { tripId, status: "ACTIVE" },
    include: [{ model: ExpenseParticipant, as: "participants" }],
    transaction,
  });

  for (const expense of expenses) {
    const payerId = ensureUser(expense.paidBy);
    paid.set(payerId, paid.get(payerId) + BigInt(String(expense.amount)));
    for (const participant of expense.participants || []) {
      const uid = ensureUser(participant.userId);
      owed.set(uid, owed.get(uid) + BigInt(String(participant.shareAmount)));
    }
  }

  const userIds = [...new Set([...paid.keys(), ...owed.keys()])].sort(
    (a, b) => a - b
  );

  return userIds.map((userId) => {
    const totalPaid = paid.get(userId) || 0n;
    const totalOwed = owed.get(userId) || 0n;
    const net = totalPaid - totalOwed;
    return {
      userId,
      totalPaid: toAmountString(totalPaid),
      totalOwed: toAmountString(totalOwed),
      net: toAmountString(net),
      netBigInt: net,
    };
  });
};

module.exports = { computeTripBalances };
