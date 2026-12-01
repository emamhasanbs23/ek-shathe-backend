const settlementService = require("./settlement.service");
const { sendSuccess } = require("../../common/response");

const generate = async (req, res, next) => {
  try {
    const data = await settlementService.generateSettlement({
      tripId: req.params.tripId,
      userId: req.user.id,
    });
    return sendSuccess(res, data, 201, "Settlement generated");
  } catch (err) {
    return next(err);
  }
};

const get = async (req, res, next) => {
  try {
    const data = await settlementService.getSettlement({
      tripId: req.params.tripId,
      userId: req.user.id,
    });
    if (data === null) {
      return sendSuccess(res, null, 200, "No settlement yet");
    }
    return sendSuccess(res, data, 200);
  } catch (err) {
    return next(err);
  }
};

const markPaid = async (req, res, next) => {
  try {
    const data = await settlementService.markPaid({
      tripId: req.params.tripId,
      settlementId: req.params.settlementId,
      userId: req.user.id,
    });
    return sendSuccess(res, data, 200, "Payment marked as paid");
  } catch (err) {
    return next(err);
  }
};

const confirm = async (req, res, next) => {
  try {
    const data = await settlementService.confirmPayment({
      tripId: req.params.tripId,
      settlementId: req.params.settlementId,
      userId: req.user.id,
    });
    return sendSuccess(res, data, 200, "Payment confirmed");
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  generate,
  get,
  markPaid,
  confirm,
};
