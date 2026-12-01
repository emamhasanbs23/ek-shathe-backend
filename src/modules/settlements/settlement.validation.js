const Joi = require("joi");

const tripIdParams = Joi.object({
  tripId: Joi.number().integer().positive().required(),
});

const settlementIdParams = Joi.object({
  tripId: Joi.number().integer().positive().required(),
  settlementId: Joi.number().integer().positive().required(),
});

module.exports = {
  tripIdParams,
  settlementIdParams,
};
