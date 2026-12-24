const express = require("express");
const validate = require("../../common/validate");
const { authenticate } = require("../../middlewares/auth.middleware");
const {
  tripIdParams,
  settlementIdParams,
  proofUploadUrlBody,
  markPaidBody,
} = require("./settlement.validation");
const settlementController = require("./settlement.controller");

const router = express.Router({ mergeParams: true });

router.use(authenticate);

router.post(
  "/settlements",
  validate({ params: tripIdParams }),
  settlementController.generate
);

router.get(
  "/settlements",
  validate({ params: tripIdParams }),
  settlementController.get
);

router.post(
  "/settlements/:settlementId/proof/upload-url",
  validate({ params: settlementIdParams, body: proofUploadUrlBody }),
  settlementController.createProofUploadUrl
);

router.post(
  "/settlements/:settlementId/mark-paid",
  (req, res, next) => {
    if (req.body == null) req.body = {};
    return next();
  },
  validate({ params: settlementIdParams, body: markPaidBody }),
  settlementController.markPaid
);

router.post(
  "/settlements/:settlementId/confirm",
  validate({ params: settlementIdParams }),
  settlementController.confirm
);

module.exports = router;
