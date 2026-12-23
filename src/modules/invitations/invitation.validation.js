const Joi = require("joi");

const invitationIdParams = Joi.object({
  tripId: Joi.number().integer().positive().required(),
  invitationId: Joi.number().integer().positive().required(),
});

const searchUsersQuery = Joi.object({
  q: Joi.string().trim().min(2).max(100).required(),
});

const createInvitationSchema = Joi.object({
  userId: Joi.number().integer().positive().required(),
});

const listInvitationsQuery = Joi.object({
  status: Joi.string()
    .valid("PENDING", "ACCEPTED", "DECLINED", "CANCELLED")
    .optional(),
});

module.exports = {
  invitationIdParams,
  searchUsersQuery,
  createInvitationSchema,
  listInvitationsQuery,
};
