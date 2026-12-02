const {
  sequelize,
  Expense,
  ExpenseParticipant,
  ExpenseAdjustment,
} = require("../../models");
const AppError = require("../../common/AppError");
const {
  equalSplitShares,
  assertPositiveIntegerAmount,
  assertNonZeroIntegerAmount,
  toAmountString,
} = require("../../utils/money.util");
const {
  getTripOrThrow,
  assertActiveMember,
  assertActiveMembers,
  assertTripStarted,
  assertLedgerUnlocked,
  assertCreatorOrOrganizer,
} = require("../../utils/tripAccess.util");
const { computeTripBalances } = require("../../utils/balance.util");
const { enqueueNotification } = require("../../queues/enqueueNotification");

const emptyToNull = (value) => {
  if (value === undefined || value === null) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  return value;
};

const toParticipantDto = (participant) => {
  const plain =
    typeof participant.toJSON === "function"
      ? participant.toJSON()
      : participant;
  return {
    id: plain.id,
    expenseId: plain.expenseId,
    userId: plain.userId,
    shareAmount: toAmountString(plain.shareAmount),
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
};

const toAdjustmentDto = (adjustment) => {
  const plain =
    typeof adjustment.toJSON === "function" ? adjustment.toJSON() : adjustment;
  return {
    id: plain.id,
    expenseId: plain.expenseId,
    tripId: plain.tripId,
    createdBy: plain.createdBy,
    amount: toAmountString(plain.amount),
    reason: plain.reason,
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
};

const toExpenseDto = (expense, participants = []) => {
  const plain = typeof expense.toJSON === "function" ? expense.toJSON() : expense;
  const rows = participants.length
    ? participants
    : plain.participants || [];
  return {
    id: plain.id,
    tripId: plain.tripId,
    createdBy: plain.createdBy,
    paidBy: plain.paidBy,
    title: plain.title,
    amount: toAmountString(plain.amount),
    type: plain.type,
    category: plain.category ?? null,
    status: plain.status,
    participants: rows.map(toParticipantDto),
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
};

const buildParticipantRows = ({ type, amount, paidBy, participantUserIds }) => {
  const amountBig = assertPositiveIntegerAmount(amount);
  const amountStr = amountBig.toString();

  if (type === "PERSONAL") {
    return [{ userId: Number(paidBy), shareAmount: amountStr }];
  }

  return equalSplitShares(amountStr, participantUserIds);
};

const findExpenseOnTripOrThrow = async (tripId, expenseId, transaction) => {
  const expense = await Expense.findOne({
    where: { id: expenseId, tripId },
    include: [{ model: ExpenseParticipant, as: "participants" }],
    transaction,
  });
  if (!expense) {
    throw new AppError("Expense not found", 404);
  }
  return expense;
};

const createExpense = async ({
  tripId,
  userId,
  title,
  amount,
  paidBy,
  type,
  participantUserIds,
  category,
}) => {
  const dto = await sequelize.transaction(async (t) => {
    const trip = await getTripOrThrow(tripId, { transaction: t });
    await assertActiveMember(tripId, userId, t);
    assertTripStarted(trip);
    await assertLedgerUnlocked(tripId, t);

    await assertActiveMember(tripId, paidBy, t);

    let participants;
    if (type === "SHARED") {
      await assertActiveMembers(tripId, participantUserIds, t);
      participants = buildParticipantRows({
        type,
        amount,
        paidBy,
        participantUserIds,
      });
    } else {
      participants = buildParticipantRows({ type, amount, paidBy });
    }

    const expense = await Expense.create(
      {
        tripId,
        createdBy: userId,
        paidBy,
        title,
        amount: assertPositiveIntegerAmount(amount).toString(),
        type,
        category: emptyToNull(category),
        status: "ACTIVE",
      },
      { transaction: t }
    );

    const rows = participants.map((p) => ({
      expenseId: expense.id,
      userId: p.userId,
      shareAmount: p.shareAmount,
    }));
    const createdParticipants = await ExpenseParticipant.bulkCreate(rows, {
      transaction: t,
    });

    return toExpenseDto(expense, createdParticipants);
  });
  await enqueueNotification({
    type: "EXPENSE_CREATED",
    tripId,
    actorUserId: userId,
    meta: { expenseTitle: dto.title },
  });
  return dto;
};

const listExpenses = async ({ tripId, userId }) => {
  await getTripOrThrow(tripId);
  await assertActiveMember(tripId, userId);

  const expenses = await Expense.findAll({
    where: { tripId, status: "ACTIVE" },
    include: [{ model: ExpenseParticipant, as: "participants" }],
    order: [["createdAt", "DESC"]],
  });

  return expenses.map((expense) => toExpenseDto(expense));
};

const getExpense = async ({ tripId, expenseId, userId }) => {
  await getTripOrThrow(tripId);
  await assertActiveMember(tripId, userId);
  const expense = await findExpenseOnTripOrThrow(tripId, expenseId);
  return toExpenseDto(expense);
};

const updateExpense = async ({ tripId, expenseId, userId, patch }) =>
  sequelize.transaction(async (t) => {
    const trip = await getTripOrThrow(tripId, { transaction: t });
    await assertActiveMember(tripId, userId, t);
    assertTripStarted(trip);
    await assertLedgerUnlocked(tripId, t);

    const expense = await findExpenseOnTripOrThrow(tripId, expenseId, t);
    assertCreatorOrOrganizer(expense, trip, userId);

    const updates = {};
    if (patch.title !== undefined) updates.title = patch.title;
    if (patch.category !== undefined) {
      updates.category = emptyToNull(patch.category);
    }

    const reSplit =
      patch.amount !== undefined ||
      patch.paidBy !== undefined ||
      patch.type !== undefined ||
      patch.participantUserIds !== undefined;

    if (reSplit) {
      const type = patch.type;
      const amount = patch.amount;
      const paidBy = patch.paidBy;
      await assertActiveMember(tripId, paidBy, t);

      let participants;
      if (type === "SHARED") {
        await assertActiveMembers(tripId, patch.participantUserIds, t);
        participants = buildParticipantRows({
          type,
          amount,
          paidBy,
          participantUserIds: patch.participantUserIds,
        });
      } else {
        participants = buildParticipantRows({ type, amount, paidBy });
      }

      updates.amount = assertPositiveIntegerAmount(amount).toString();
      updates.paidBy = paidBy;
      updates.type = type;

      await ExpenseParticipant.destroy({
        where: { expenseId: expense.id },
        transaction: t,
      });
      await ExpenseParticipant.bulkCreate(
        participants.map((p) => ({
          expenseId: expense.id,
          userId: p.userId,
          shareAmount: p.shareAmount,
        })),
        { transaction: t }
      );
    }

    await expense.update(updates, { transaction: t });
    const refreshed = await findExpenseOnTripOrThrow(tripId, expenseId, t);
    return toExpenseDto(refreshed);
  });

const deleteExpense = async ({ tripId, expenseId, userId }) =>
  sequelize.transaction(async (t) => {
    const trip = await getTripOrThrow(tripId, { transaction: t });
    await assertActiveMember(tripId, userId, t);
    assertTripStarted(trip);
    await assertLedgerUnlocked(tripId, t);

    const expense = await findExpenseOnTripOrThrow(tripId, expenseId, t);
    assertCreatorOrOrganizer(expense, trip, userId);

    await ExpenseParticipant.destroy({
      where: { expenseId: expense.id },
      transaction: t,
    });
    await ExpenseAdjustment.destroy({
      where: { expenseId: expense.id },
      transaction: t,
    });
    await expense.destroy({ transaction: t });
    return { id: expenseId };
  });

const addAdjustment = async ({
  tripId,
  expenseId,
  userId,
  amount,
  reason,
}) =>
  sequelize.transaction(async (t) => {
    const trip = await getTripOrThrow(tripId, { transaction: t });
    await assertActiveMember(tripId, userId, t);
    assertTripStarted(trip);
    await assertLedgerUnlocked(tripId, t);

    const expense = await findExpenseOnTripOrThrow(tripId, expenseId, t);
    assertCreatorOrOrganizer(expense, trip, userId);

    const adjustment = await ExpenseAdjustment.create(
      {
        expenseId: expense.id,
        tripId,
        createdBy: userId,
        amount: assertNonZeroIntegerAmount(amount).toString(),
        reason,
      },
      { transaction: t }
    );

    return toAdjustmentDto(adjustment);
  });

const listAdjustments = async ({ tripId, expenseId, userId }) => {
  await getTripOrThrow(tripId);
  await assertActiveMember(tripId, userId);
  await findExpenseOnTripOrThrow(tripId, expenseId);

  const adjustments = await ExpenseAdjustment.findAll({
    where: { tripId, expenseId },
    order: [["createdAt", "DESC"]],
  });

  return adjustments.map(toAdjustmentDto);
};

const getBalances = async ({ tripId, userId }) => {
  await getTripOrThrow(tripId);
  await assertActiveMember(tripId, userId);
  const balances = await computeTripBalances(tripId);
  return balances.map(({ userId: id, totalPaid, totalOwed, net }) => ({
    userId: id,
    totalPaid,
    totalOwed,
    net,
  }));
};

module.exports = {
  createExpense,
  listExpenses,
  getExpense,
  updateExpense,
  deleteExpense,
  addAdjustment,
  listAdjustments,
  getBalances,
};
