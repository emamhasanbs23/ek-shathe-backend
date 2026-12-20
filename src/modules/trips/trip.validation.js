const Joi = require("joi");

const tripIdParams = Joi.object({
  tripId: Joi.number().integer().positive().required(),
});

const requestIdParams = Joi.object({
  tripId: Joi.number().integer().positive().required(),
  requestId: Joi.number().integer().positive().required(),
});

const utcDateOnly = (value) => {
  const d = new Date(value);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
};

const startOfTodayUtc = () => {
  const now = new Date();
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
};

const createTripSchema = Joi.object({
  destination: Joi.string().trim().min(1).max(150).required(),
  startDate: Joi.date()
    .iso()
    .required()
    .custom((value, helpers) => {
      if (utcDateOnly(value) < startOfTodayUtc()) {
        return helpers.message('"startDate" must not be before today');
      }
      return value;
    }),
  endDate: Joi.date().iso().min(Joi.ref("startDate")).required(),
  capacity: Joi.number().integer().min(2).required(),
  title: Joi.string().trim().max(150).allow("", null),
  description: Joi.string().trim().allow("", null),
  origin: Joi.string().trim().min(1).max(150).required(),
});

const joinRequestBodySchema = Joi.object({
  message: Joi.string().trim().max(1000).allow("", null),
}).default({});

const listJoinRequestsQuery = Joi.object({
  status: Joi.string().valid("PENDING", "ACCEPTED", "REJECTED").optional(),
});

const dateOnly = Joi.string()
  .pattern(/^\d{4}-\d{2}-\d{2}$/)
  .custom((value, helpers) => {
    const d = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) {
      return helpers.error("date.base");
    }
    return value;
  })
  .messages({
    "string.pattern.base": "{{#label}} must be a date in YYYY-MM-DD format",
    "date.base": "{{#label}} must be a valid date",
  });

const keywordQuery = Joi.string().trim().max(100).allow("").optional();

const discoverTripsQuery = Joi.object({
  q: keywordQuery,
  from: dateOnly.optional(),
  to: dateOnly.optional(),
}).custom((value, helpers) => {
  if (value.from && value.to && value.to < value.from) {
    return helpers.message('"to" must not be before "from"');
  }
  return value;
});

const listMineQuery = Joi.object({
  q: keywordQuery,
});

const updateStatusSchema = Joi.object({
  status: Joi.string().valid("STARTED", "CANCELLED").required(),
});

module.exports = {
  tripIdParams,
  requestIdParams,
  createTripSchema,
  joinRequestBodySchema,
  listJoinRequestsQuery,
  discoverTripsQuery,
  listMineQuery,
  updateStatusSchema,
};
