const express = require("express");
const validate = require("../../common/validate");
const { authenticate } = require("../../middlewares/auth.middleware");
const { tripIdParams } = require("../trips/trip.validation");
const {
  invitationIdParams,
  searchUsersQuery,
  createInvitationSchema,
  listInvitationsQuery,
} = require("./invitation.validation");
const invitationController = require("./invitation.controller");

// Mounted at /api/v1/trips ahead of the trip router. Auth is per route so
// unrelated /trips paths fall through untouched.
const router = express.Router();

router.get(
  "/:tripId/invitable-users",
  authenticate,
  validate({ params: tripIdParams, query: searchUsersQuery }),
  invitationController.searchUsers
);

router.post(
  "/:tripId/invitations",
  authenticate,
  validate({ params: tripIdParams, body: createInvitationSchema }),
  invitationController.create
);

router.get(
  "/:tripId/invitations",
  authenticate,
  validate({ params: tripIdParams, query: listInvitationsQuery }),
  invitationController.list
);

// Declared before `/:invitationId/*` so `me` is never read as an id.
router.get(
  "/:tripId/invitations/me",
  authenticate,
  validate({ params: tripIdParams }),
  invitationController.getMine
);

router.delete(
  "/:tripId/invitations/:invitationId",
  authenticate,
  validate({ params: invitationIdParams }),
  invitationController.cancel
);

router.post(
  "/:tripId/invitations/:invitationId/accept",
  authenticate,
  validate({ params: invitationIdParams }),
  invitationController.accept
);

router.post(
  "/:tripId/invitations/:invitationId/decline",
  authenticate,
  validate({ params: invitationIdParams }),
  invitationController.decline
);

module.exports = router;
