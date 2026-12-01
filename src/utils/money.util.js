const AppError = require("../common/AppError");

const assertPositiveIntegerAmount = (value) => {
  let n;
  try {
    n = typeof value === "bigint" ? value : BigInt(String(value));
  } catch {
    throw new AppError("Amount must be a positive integer (poisha)", 400);
  }
  if (n <= 0n) {
    throw new AppError("Amount must be a positive integer (poisha)", 400);
  }
  return n;
};

const assertNonZeroIntegerAmount = (value) => {
  let n;
  try {
    n = typeof value === "bigint" ? value : BigInt(String(value));
  } catch {
    throw new AppError("Amount must be a non-zero integer (poisha)", 400);
  }
  if (n === 0n) {
    throw new AppError("Amount must be a non-zero integer (poisha)", 400);
  }
  return n;
};

/** @returns {{ userId: number, shareAmount: string }[]} */
const equalSplitShares = (totalAmount, userIds) => {
  const total = assertPositiveIntegerAmount(totalAmount);
  const ids = [...new Set(userIds.map(Number))].filter(
    (id) => Number.isInteger(id) && id > 0
  );
  if (ids.length === 0) {
    throw new AppError("At least one participant is required", 400);
  }
  ids.sort((a, b) => a - b);
  const n = BigInt(ids.length);
  const base = total / n;
  let rem = total % n;
  return ids.map((userId) => {
    const share = base + (rem > 0n ? 1n : 0n);
    if (rem > 0n) rem -= 1n;
    return { userId, shareAmount: share.toString() };
  });
};

/** Split a signed adjustment across participant userIds (same remainder rule). */
const equalSplitSignedAmount = (signedAmount, userIds) => {
  const amount = assertNonZeroIntegerAmount(signedAmount);
  const negative = amount < 0n;
  const abs = negative ? -amount : amount;
  const shares = equalSplitShares(abs.toString(), userIds);
  return shares.map((row) => ({
    userId: row.userId,
    shareAmount: negative ? `-${row.shareAmount}` : row.shareAmount,
  }));
};

const toAmountString = (value) => {
  if (value === null || value === undefined) return null;
  return String(value);
};

module.exports = {
  assertPositiveIntegerAmount,
  assertNonZeroIntegerAmount,
  equalSplitShares,
  equalSplitSignedAmount,
  toAmountString,
};
