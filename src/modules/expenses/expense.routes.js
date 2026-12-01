const express = require("express");
const validate = require("../../common/validate");
const { authenticate } = require("../../middlewares/auth.middleware");
const {
  tripIdParams,
  expenseIdParams,
  createExpenseSchema,
  updateExpenseSchema,
  createAdjustmentSchema,
} = require("./expense.validation");
const expenseController = require("./expense.controller");

const router = express.Router({ mergeParams: true });

router.use(authenticate);

router.get(
  "/balances",
  validate({ params: tripIdParams }),
  expenseController.balances
);

router.post(
  "/expenses",
  validate({ params: tripIdParams, body: createExpenseSchema }),
  expenseController.create
);

router.get(
  "/expenses",
  validate({ params: tripIdParams }),
  expenseController.list
);

router.get(
  "/expenses/:expenseId",
  validate({ params: expenseIdParams }),
  expenseController.getById
);

router.patch(
  "/expenses/:expenseId",
  validate({ params: expenseIdParams, body: updateExpenseSchema }),
  expenseController.update
);

router.delete(
  "/expenses/:expenseId",
  validate({ params: expenseIdParams }),
  expenseController.remove
);

router.post(
  "/expenses/:expenseId/adjustments",
  validate({ params: expenseIdParams, body: createAdjustmentSchema }),
  expenseController.addAdjustment
);

router.get(
  "/expenses/:expenseId/adjustments",
  validate({ params: expenseIdParams }),
  expenseController.listAdjustments
);

module.exports = router;
