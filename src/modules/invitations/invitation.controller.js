const invitationService = require("./invitation.service");
const { sendSuccess } = require("../../common/response");

const searchUsers = async (req, res, next) => {
  try {
    const data = await invitationService.searchInvitableUsers({
      tripId: req.params.tripId,
      userId: req.user.id,
      q: req.query.q,
    });
    return sendSuccess(res, data, 200);
  } catch (err) {
    return next(err);
  }
};

const create = async (req, res, next) => {
  try {
    const data = await invitationService.createInvitation({
      tripId: req.params.tripId,
      userId: req.user.id,
      invitedUserId: req.body.userId,
    });
    return sendSuccess(res, data, 201, "Invitation sent");
  } catch (err) {
    return next(err);
  }
};

const list = async (req, res, next) => {
  try {
    const data = await invitationService.listInvitations({
      tripId: req.params.tripId,
      userId: req.user.id,
      status: req.query.status,
    });
    return sendSuccess(res, data, 200);
  } catch (err) {
    return next(err);
  }
};

const getMine = async (req, res, next) => {
  try {
    const data = await invitationService.getMyInvitation({
      tripId: req.params.tripId,
      userId: req.user.id,
    });
    return sendSuccess(res, data, 200);
  } catch (err) {
    return next(err);
  }
};

const cancel = async (req, res, next) => {
  try {
    const data = await invitationService.cancelInvitation({
      tripId: req.params.tripId,
      invitationId: req.params.invitationId,
      userId: req.user.id,
    });
    return sendSuccess(res, data, 200, "Invitation cancelled");
  } catch (err) {
    return next(err);
  }
};

const accept = async (req, res, next) => {
  try {
    const data = await invitationService.acceptInvitation({
      tripId: req.params.tripId,
      invitationId: req.params.invitationId,
      userId: req.user.id,
    });
    return sendSuccess(res, data, 200, "Invitation accepted");
  } catch (err) {
    return next(err);
  }
};

const decline = async (req, res, next) => {
  try {
    const data = await invitationService.declineInvitation({
      tripId: req.params.tripId,
      invitationId: req.params.invitationId,
      userId: req.user.id,
    });
    return sendSuccess(res, data, 200, "Invitation declined");
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  searchUsers,
  create,
  list,
  getMine,
  cancel,
  accept,
  decline,
};
