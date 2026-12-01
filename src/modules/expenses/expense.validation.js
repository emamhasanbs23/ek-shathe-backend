const Joi = require("joi");

const tripIdParams = Joi.object({
  tripId: Joi.number().integer().positive().required(),
});

const expenseIdParams = Joi.object({
  tripId: Joi.number().integer().positive().required(),
  expenseId: Joi.number().integer().positive().required(),
});

const positiveAmount = Joi.alternatives()
  .try(
    Joi.number().integer().positive(),
    Joi.string().pattern(/^[1-9]\d*$/)
  )
  .required();

const createExpenseSchema = Joi.object({
  title: Joi.string().trim().min(1).max(200).required(),
  amount: positiveAmount,
  paidBy: Joi.number().integer().positive().required(),
  type: Joi.string().valid("SHARED", "PERSONAL").required(),
  participantUserIds: Joi.when("type", {
    is: "SHARED",
    then: Joi.array()
      .items(Joi.number().integer().positive())
      .min(1)
      .required(),
    otherwise: Joi.forbidden(),
  }),
  category: Joi.string().trim().max(80).allow("", null),
});

const updateExpenseSchema = Joi.object({
  title: Joi.string().trim().min(1).max(200),
  category: Joi.string().trim().max(80).allow("", null),
  amount: Joi.alternatives().try(
    Joi.number().integer().positive(),
    Joi.string().pattern(/^[1-9]\d*$/)
  ),
  paidBy: Joi.number().integer().positive(),
  type: Joi.string().valid("SHARED", "PERSONAL"),
  participantUserIds: Joi.array()
    .items(Joi.number().integer().positive())
    .min(1),
})
  .min(1)
  .custom((value, helpers) => {
    const splitKeys = ["amount", "paidBy", "type", "participantUserIds"];
    const present = splitKeys.filter((k) => value[k] !== undefined);
    if (present.length === 0) return value;

    if (!value.type || value.amount === undefined || value.paidBy === undefined) {
      return helpers.message(
        "amount, paidBy, and type are required when changing split fields"
      );
    }

    if (value.type === "SHARED") {
      if (!value.participantUserIds || value.participantUserIds.length < 1) {
        return helpers.message(
          "participantUserIds is required for SHARED expenses"
        );
      }
    } else if (value.participantUserIds !== undefined) {
      return helpers.message(
        "participantUserIds is not allowed for PERSONAL expenses"
      );
    }

    return value;
  });

const createAdjustmentSchema = Joi.object({
  amount: Joi.alternatives()
    .try(
      Joi.number().integer().invalid(0),
      Joi.string().pattern(/^-?[1-9]\d*$/)
    )
    .required(),
  reason: Joi.string().trim().min(1).max(500).required(),
});

module.exports = {
  tripIdParams,
  expenseIdParams,
  createExpenseSchema,
  updateExpenseSchema,
  createAdjustmentSchema,
};
