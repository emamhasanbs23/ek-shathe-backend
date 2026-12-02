const {
  sequelize,
  SettlementSnapshot,
  Settlement,
  SettlementPayment,
} = require("../../models");
const AppError = require("../../common/AppError");
const { toAmountString } = require("../../utils/money.util");
const { computeTripBalances } = require("../../utils/balance.util");
const {
  getTripOrThrow,
  assertActiveMember,
  assertLedgerUnlocked,
} = require("../../utils/tripAccess.util");
const { invalidateTripCaches } = require("../../utils/cache.util");
const { enqueueNotification } = require("../../queues/enqueueNotification");

const buildTransfers = (balances) => {
  const debtors = balances
    .filter((b) => b.netBigInt < 0n)
    .map((b) => ({ userId: b.userId, remaining: -b.netBigInt }))
    .sort((a, b) => (a.remaining > b.remaining ? -1 : 1));
  const creditors = balances
    .filter((b) => b.netBigInt > 0n)
    .map((b) => ({ userId: b.userId, remaining: b.netBigInt }))
    .sort((a, b) => (a.remaining > b.remaining ? -1 : 1));

  const transfers = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay =
      debtors[i].remaining < creditors[j].remaining
        ? debtors[i].remaining
        : creditors[j].remaining;
    if (pay > 0n) {
      transfers.push({
        fromUserId: debtors[i].userId,
        toUserId: creditors[j].userId,
        amount: pay.toString(),
      });
    }
    debtors[i].remaining -= pay;
    creditors[j].remaining -= pay;
    if (debtors[i].remaining === 0n) i += 1;
    if (creditors[j].remaining === 0n) j += 1;
  }
  return transfers;
};

const toPaymentDto = (payment) => {
  const plain =
    typeof payment.toJSON === "function" ? payment.toJSON() : payment;
  return {
    id: plain.id,
    settlementId: plain.settlementId,
    amount: toAmountString(plain.amount),
    status: plain.status,
    markedPaidAt: plain.markedPaidAt ?? null,
    confirmedAt: plain.confirmedAt ?? null,
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
};

const toSettlementDto = (settlement) => {
  const plain =
    typeof settlement.toJSON === "function" ? settlement.toJSON() : settlement;
  return {
    id: plain.id,
    snapshotId: plain.snapshotId,
    tripId: plain.tripId,
    fromUserId: plain.fromUserId,
    toUserId: plain.toUserId,
    amount: toAmountString(plain.amount),
    payment: plain.payment ? toPaymentDto(plain.payment) : null,
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
};

const toSnapshotDto = (snapshot, settlements = []) => {
  const plain =
    typeof snapshot.toJSON === "function" ? snapshot.toJSON() : snapshot;
  let balances = [];
  try {
    balances = JSON.parse(plain.balancesJson);
  } catch {
    balances = [];
  }
  const settlementDtos = settlements.map(toSettlementDto);
  const allPaymentsConfirmed =
    settlementDtos.length === 0 ||
    settlementDtos.every((s) => s.payment?.status === "CONFIRMED");
  return {
    id: plain.id,
    tripId: plain.tripId,
    generatedBy: plain.generatedBy,
    status: plain.status,
    balances,
    generatedAt: plain.generatedAt,
    settlements: settlementDtos,
    allPaymentsConfirmed,
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
};

const generateSettlement = async ({ tripId, userId }) => {
  const snapshotDto = await sequelize.transaction(async (t) => {
    const trip = await getTripOrThrow(tripId, {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    if (trip.status !== "STARTED") {
      throw new AppError(
        "Settlement can only be generated while the trip is STARTED",
        409
      );
    }
    if (Number(trip.organizerId) !== Number(userId)) {
      throw new AppError("Only the trip organizer can generate a settlement", 403);
    }
    await assertLedgerUnlocked(tripId, t);

    const balances = await computeTripBalances(tripId, t);
    const balanceDto = balances.map(
      ({ userId: id, totalPaid, totalOwed, net }) => ({
        userId: id,
        totalPaid,
        totalOwed,
        net,
      })
    );
    const transfers = buildTransfers(balances);

    const snapshot = await SettlementSnapshot.create(
      {
        tripId,
        generatedBy: userId,
        status: "ACTIVE",
        balancesJson: JSON.stringify(balanceDto),
        generatedAt: new Date(),
      },
      { transaction: t }
    );

    const settlements = [];
    for (const transfer of transfers) {
      const settlement = await Settlement.create(
        {
          snapshotId: snapshot.id,
          tripId,
          fromUserId: transfer.fromUserId,
          toUserId: transfer.toUserId,
          amount: transfer.amount,
        },
        { transaction: t }
      );
      const payment = await SettlementPayment.create(
        {
          settlementId: settlement.id,
          amount: transfer.amount,
          status: "PENDING",
        },
        { transaction: t }
      );
      settlement.setDataValue("payment", payment);
      settlements.push(settlement);
    }

    await trip.update({ status: "SETTLING" }, { transaction: t });

    return toSnapshotDto(snapshot, settlements);
  });
  await invalidateTripCaches(tripId);
  await enqueueNotification({
    type: "TRIP_SETTLING",
    tripId,
    actorUserId: userId,
  });
  return snapshotDto;
};

const getSettlement = async ({ tripId, userId }) => {
  await getTripOrThrow(tripId);
  await assertActiveMember(tripId, userId);

  const snapshot = await SettlementSnapshot.findOne({
    where: { tripId, status: "ACTIVE" },
    include: [
      {
        model: Settlement,
        as: "settlements",
        include: [{ model: SettlementPayment, as: "payment" }],
      },
    ],
    order: [[{ model: Settlement, as: "settlements" }, "id", "ASC"]],
  });

  if (!snapshot) {
    return null;
  }

  return toSnapshotDto(snapshot, snapshot.settlements || []);
};

const findSettlementOnTripOrThrow = async (tripId, settlementId, transaction) => {
  const settlement = await Settlement.findOne({
    where: { id: settlementId, tripId },
    include: [{ model: SettlementPayment, as: "payment" }],
    transaction,
  });
  if (!settlement || !settlement.payment) {
    throw new AppError("Settlement not found", 404);
  }
  return settlement;
};

const assertTripSettling = (trip) => {
  if (trip.status !== "SETTLING") {
    throw new AppError(
      "Settlement payments are only allowed while the trip is SETTLING",
      409
    );
  }
};

const markPaid = async ({ tripId, settlementId, userId }) => {
  const dto = await sequelize.transaction(async (t) => {
    const trip = await getTripOrThrow(tripId, { transaction: t });
    assertTripSettling(trip);
    await assertActiveMember(tripId, userId, t);

    const settlement = await findSettlementOnTripOrThrow(
      tripId,
      settlementId,
      t
    );
    if (Number(settlement.fromUserId) !== Number(userId)) {
      throw new AppError("Only the assigned payer can mark this as paid", 403);
    }
    if (settlement.payment.status !== "PENDING") {
      throw new AppError("Payment is not in PENDING status", 409);
    }

    await settlement.payment.update(
      {
        status: "MARKED_PAID",
        markedPaidAt: new Date(),
      },
      { transaction: t }
    );

    const refreshed = await findSettlementOnTripOrThrow(
      tripId,
      settlementId,
      t
    );
    return toSettlementDto(refreshed);
  });
  await enqueueNotification({
    type: "PAYMENT_MARKED_PAID",
    tripId,
    actorUserId: userId,
    meta: { targetUserId: dto.toUserId },
  });
  return dto;
};

const confirmPayment = async ({ tripId, settlementId, userId }) => {
  const dto = await sequelize.transaction(async (t) => {
    const trip = await getTripOrThrow(tripId, { transaction: t });
    assertTripSettling(trip);
    await assertActiveMember(tripId, userId, t);

    const settlement = await findSettlementOnTripOrThrow(
      tripId,
      settlementId,
      t
    );
    if (Number(settlement.toUserId) !== Number(userId)) {
      throw new AppError(
        "Only the assigned receiver can confirm this payment",
        403
      );
    }
    if (settlement.payment.status !== "MARKED_PAID") {
      throw new AppError(
        "Payment must be MARKED_PAID before confirmation",
        409
      );
    }

    await settlement.payment.update(
      {
        status: "CONFIRMED",
        confirmedAt: new Date(),
      },
      { transaction: t }
    );

    const refreshed = await findSettlementOnTripOrThrow(
      tripId,
      settlementId,
      t
    );
    return toSettlementDto(refreshed);
  });
  await enqueueNotification({
    type: "PAYMENT_CONFIRMED",
    tripId,
    actorUserId: userId,
    meta: { targetUserId: dto.fromUserId },
  });
  return dto;
};

module.exports = {
  generateSettlement,
  getSettlement,
  markPaid,
  confirmPayment,
};
