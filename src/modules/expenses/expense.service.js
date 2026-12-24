const crypto = require("crypto");
const {
  PutObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
} = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
const { sequelize, Expense, ExpenseParticipant } = require("../../models");
const AppError = require("../../common/AppError");
const env = require("../../config/env");
const {
  getS3Client,
  getS3PublicClient,
  getS3Config,
  buildPublicUrl,
} = require("../../config/s3");
const {
  equalSplitShares,
  assertPositiveIntegerAmount,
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
const { ALLOWED_RECEIPT_CONTENT_TYPES } = require("./expense.validation");

const RECEIPT_EXT_BY_TYPE = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const RECEIPT_KEY_PATTERN =
  /^receipts\/(\d+)\/(\d+)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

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

const toExpenseDto = (expense, participants = []) => {
  const plain =
    typeof expense.toJSON === "function" ? expense.toJSON() : expense;
  const rows = participants.length ? participants : plain.participants || [];
  return {
    id: plain.id,
    tripId: plain.tripId,
    createdBy: plain.createdBy,
    paidBy: plain.paidBy,
    title: plain.title,
    amount: toAmountString(plain.amount),
    type: plain.type,
    category: plain.category ?? null,
    receiptUrl: buildPublicUrl(plain.receiptKey),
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

const signReceiptUpload = ({ objectKey, userId, tripId, exp }) => {
  const payload = `${objectKey}.${userId}.${tripId}.${exp}`;
  return crypto
    .createHmac("sha256", env.jwt.accessSecret)
    .update(payload)
    .digest("hex");
};

const verifyReceiptUploadSig = ({ objectKey, userId, tripId, exp, sig }) => {
  if (!objectKey || !userId || !tripId || !exp || !sig) return false;
  const expected = signReceiptUpload({
    objectKey,
    userId: Number(userId),
    tripId: Number(tripId),
    exp: Number(exp),
  });
  try {
    return crypto.timingSafeEqual(
      Buffer.from(String(sig)),
      Buffer.from(expected)
    );
  } catch {
    return false;
  }
};

const assertReceiptKeyOwnedByUser = (objectKey, tripId, userId) => {
  const match = RECEIPT_KEY_PATTERN.exec(objectKey || "");
  if (
    !match ||
    Number(match[1]) !== Number(tripId) ||
    Number(match[2]) !== Number(userId)
  ) {
    throw new AppError("Invalid receipt object key", 400);
  }
};

const assertReceiptObjectExists = async (objectKey) => {
  const cfg = getS3Config();
  try {
    await getS3Client().send(
      new HeadObjectCommand({
        Bucket: cfg.bucket,
        Key: objectKey,
      })
    );
  } catch (error) {
    const status = error && (error.$metadata || {}).httpStatusCode;
    if (status === 404 || (error && error.name === "NotFound")) {
      throw new AppError("Uploaded receipt not found in storage", 400);
    }
    console.error(
      "Failed to confirm receipt object:",
      error && error.message ? error.message : error
    );
    throw new AppError("Receipt storage unavailable", 503);
  }
};

const createReceiptUploadUrl = async ({ tripId, userId, contentType }) => {
  if (!ALLOWED_RECEIPT_CONTENT_TYPES.includes(contentType)) {
    throw new AppError("Unsupported content type", 400);
  }

  const trip = await getTripOrThrow(tripId);
  await assertActiveMember(tripId, userId);
  assertTripStarted(trip);
  await assertLedgerUnlocked(tripId);

  const cfg = getS3Config();
  const ext = RECEIPT_EXT_BY_TYPE[contentType];
  const objectKey = `receipts/${tripId}/${userId}/${crypto.randomUUID()}.${ext}`;
  const expiresIn = cfg.uploadExpiresSeconds;

  try {
    let uploadUrl;

    if (env.publicApiBaseUrl) {
      const exp = Math.floor(Date.now() / 1000) + expiresIn;
      const sig = signReceiptUpload({ objectKey, userId, tripId, exp });
      const q = new URLSearchParams({
        objectKey,
        userId: String(userId),
        tripId: String(tripId),
        exp: String(exp),
        sig,
      });
      uploadUrl = `${env.publicApiBaseUrl}/api/v1/trips/${tripId}/expenses/receipt/upload?${q}`;
    } else {
      const command = new PutObjectCommand({
        Bucket: cfg.bucket,
        Key: objectKey,
        ContentType: contentType,
      });
      uploadUrl = await getSignedUrl(getS3PublicClient(), command, {
        expiresIn,
      });
    }

    return {
      uploadUrl,
      objectKey,
      publicUrl: buildPublicUrl(objectKey),
      expiresIn,
    };
  } catch (error) {
    console.error(
      "Failed to create receipt upload URL:",
      error && error.message ? error.message : error
    );
    throw new AppError("Receipt storage unavailable", 503);
  }
};

const putReceiptObject = async ({
  objectKey,
  userId,
  tripId,
  exp,
  sig,
  body,
  contentType,
}) => {
  if (!verifyReceiptUploadSig({ objectKey, userId, tripId, exp, sig })) {
    throw new AppError("Invalid upload signature", 403);
  }
  if (Number(exp) < Math.floor(Date.now() / 1000)) {
    throw new AppError("Upload URL expired", 403);
  }
  assertReceiptKeyOwnedByUser(objectKey, Number(tripId), Number(userId));
  if (!ALLOWED_RECEIPT_CONTENT_TYPES.includes(contentType)) {
    throw new AppError("Unsupported content type", 400);
  }
  if (!body || !Buffer.isBuffer(body) || body.length === 0) {
    throw new AppError("Empty upload body", 400);
  }
  if (body.length > 5 * 1024 * 1024) {
    throw new AppError("Receipt too large (max 5MB)", 413);
  }

  const trip = await getTripOrThrow(tripId);
  await assertActiveMember(tripId, Number(userId));
  assertTripStarted(trip);
  await assertLedgerUnlocked(tripId);

  const cfg = getS3Config();
  try {
    await getS3Client().send(
      new PutObjectCommand({
        Bucket: cfg.bucket,
        Key: objectKey,
        Body: body,
        ContentType: contentType,
      })
    );
  } catch (error) {
    console.error(
      "Failed to store receipt object:",
      error && error.message ? error.message : error
    );
    throw new AppError("Receipt storage unavailable", 503);
  }
};

const deleteReceiptObject = async (objectKey) => {
  if (!objectKey) return;
  const cfg = getS3Config();
  try {
    await getS3Client().send(
      new DeleteObjectCommand({
        Bucket: cfg.bucket,
        Key: objectKey,
      })
    );
  } catch (error) {
    console.error(
      "Failed to delete receipt object:",
      error && error.message ? error.message : error
    );
  }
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
  receiptObjectKey,
}) => {
  const receiptKey = emptyToNull(receiptObjectKey);
  if (receiptKey) {
    assertReceiptKeyOwnedByUser(receiptKey, tripId, userId);
    await assertReceiptObjectExists(receiptKey);
  }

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
        receiptKey,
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

const deleteExpense = async ({ tripId, expenseId, userId }) => {
  const receiptKey = await sequelize.transaction(async (t) => {
    const trip = await getTripOrThrow(tripId, { transaction: t });
    await assertActiveMember(tripId, userId, t);
    assertTripStarted(trip);
    await assertLedgerUnlocked(tripId, t);

    const expense = await findExpenseOnTripOrThrow(tripId, expenseId, t);
    assertCreatorOrOrganizer(expense, trip, userId);

    const key = expense.receiptKey;
    await ExpenseParticipant.destroy({
      where: { expenseId: expense.id },
      transaction: t,
    });
    await expense.destroy({ transaction: t });
    return key;
  });
  await deleteReceiptObject(receiptKey);
  return { id: expenseId };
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
  getBalances,
  createReceiptUploadUrl,
  putReceiptObject,
};
