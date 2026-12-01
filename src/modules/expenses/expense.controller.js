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

const addAdjustment = async (req, res, next) => {
  try {
    const data = await expenseService.addAdjustment({
      tripId: req.params.tripId,
      expenseId: req.params.expenseId,
      userId: req.user.id,
      amount: req.body.amount,
      reason: req.body.reason,
    });
    return sendSuccess(res, data, 201, "Adjustment added");
  } catch (err) {
    return next(err);
  }
};

const listAdjustments = async (req, res, next) => {
  try {
    const data = await expenseService.listAdjustments({
      tripId: req.params.tripId,
      expenseId: req.params.expenseId,
      userId: req.user.id,
    });
    return sendSuccess(res, data, 200);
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

module.exports = {
  create,
  list,
  getById,
  update,
  remove,
  addAdjustment,
  listAdjustments,
  balances,
};
