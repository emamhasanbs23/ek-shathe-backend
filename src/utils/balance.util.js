const {
  Expense,
  ExpenseParticipant,
  ExpenseAdjustment,
  TripMember,
} = require("../models");
const {
  equalSplitSignedAmount,
  toAmountString,
} = require("./money.util");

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

  const expenseById = new Map();
  for (const expense of expenses) {
    expenseById.set(expense.id, expense);
    const payerId = ensureUser(expense.paidBy);
    paid.set(payerId, paid.get(payerId) + BigInt(String(expense.amount)));
    for (const participant of expense.participants || []) {
      const uid = ensureUser(participant.userId);
      owed.set(uid, owed.get(uid) + BigInt(String(participant.shareAmount)));
    }
  }

  const adjustments = await ExpenseAdjustment.findAll({
    where: { tripId },
    transaction,
  });

  for (const adjustment of adjustments) {
    const expense = expenseById.get(adjustment.expenseId);
    if (!expense) continue;

    const payerId = ensureUser(expense.paidBy);
    const adjAmount = BigInt(String(adjustment.amount));
    paid.set(payerId, paid.get(payerId) + adjAmount);

    const participantIds = (expense.participants || []).map((p) =>
      Number(p.userId)
    );
    if (participantIds.length === 0) continue;

    const shares = equalSplitSignedAmount(adjAmount.toString(), participantIds);
    for (const share of shares) {
      const uid = ensureUser(share.userId);
      owed.set(uid, owed.get(uid) + BigInt(share.shareAmount));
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
