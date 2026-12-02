const Joi = require("joi");

const listQuery = Joi.object({
  limit: Joi.number().integer().min(1).max(100).default(50),
  offset: Joi.number().integer().min(0).default(0),
});

const notificationIdParams = Joi.object({
  id: Joi.number().integer().positive().required(),
});

module.exports = {
  listQuery,
  notificationIdParams,
};
