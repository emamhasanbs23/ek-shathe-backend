const express = require("express");
const validate = require("../../common/validate");
const { authenticate } = require("../../middlewares/auth.middleware");
const {
  tripIdParams,
  expenseIdParams,
  createExpenseSchema,
  updateExpenseSchema,
  receiptUploadUrlBody,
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
  "/expenses/receipt/upload-url",
  validate({ params: tripIdParams, body: receiptUploadUrlBody }),
  expenseController.createReceiptUploadUrl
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

module.exports = router;
