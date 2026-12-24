const expenseService = require("./expense.service");
const { sendSuccess } = require("../../common/response");

const create = async (req, res, next) => {
  try {
    const data = await expenseService.createExpense({
      tripId: req.params.tripId,
      userId: req.user.id,
      ...req.body,
    });
    return sendSuccess(res, data, 201, "Expense created");
  } catch (err) {
    return next(err);
  }
};

const list = async (req, res, next) => {
  try {
    const data = await expenseService.listExpenses({
      tripId: req.params.tripId,
      userId: req.user.id,
    });
    return sendSuccess(res, data, 200);
  } catch (err) {
    return next(err);
  }
};

const getById = async (req, res, next) => {
  try {
    const data = await expenseService.getExpense({
      tripId: req.params.tripId,
      expenseId: req.params.expenseId,
      userId: req.user.id,
    });
    return sendSuccess(res, data, 200);
  } catch (err) {
    return next(err);
  }
};

const update = async (req, res, next) => {
  try {
    const data = await expenseService.updateExpense({
      tripId: req.params.tripId,
      expenseId: req.params.expenseId,
      userId: req.user.id,
      patch: req.body,
    });
    return sendSuccess(res, data, 200, "Expense updated");
  } catch (err) {
    return next(err);
  }
};

const remove = async (req, res, next) => {
  try {
    const data = await expenseService.deleteExpense({
      tripId: req.params.tripId,
      expenseId: req.params.expenseId,
      userId: req.user.id,
    });
    return sendSuccess(res, data, 200, "Expense deleted");
  } catch (err) {
    return next(err);
  }
};

const balances = async (req, res, next) => {
  try {
    const data = await expenseService.getBalances({
      tripId: req.params.tripId,
      userId: req.user.id,
    });
    return sendSuccess(res, data, 200);
  } catch (err) {
    return next(err);
  }
};

const createReceiptUploadUrl = async (req, res, next) => {
  try {
    const data = await expenseService.createReceiptUploadUrl({
      tripId: req.params.tripId,
      userId: req.user.id,
      contentType: req.body.contentType,
    });
    return sendSuccess(res, data, 200);
  } catch (err) {
    return next(err);
  }
};

/** Signed PUT (no JWT) — body is raw image bytes. */
const putReceiptUpload = async (req, res, next) => {
  try {
    await expenseService.putReceiptObject({
      objectKey: req.query.objectKey,
      userId: req.query.userId,
      tripId: req.params.tripId,
      exp: req.query.exp,
      sig: req.query.sig,
      body: req.body,
      contentType: req.headers["content-type"],
    });
    return res.status(200).end();
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  create,
  list,
  getById,
  update,
  remove,
  balances,
  createReceiptUploadUrl,
  putReceiptUpload,
};
