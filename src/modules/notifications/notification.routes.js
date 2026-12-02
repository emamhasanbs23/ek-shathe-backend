const express = require("express");
const validate = require("../../common/validate");
const { authenticate } = require("../../middlewares/auth.middleware");
const {
  listQuery,
  notificationIdParams,
} = require("./notification.validation");
const notificationController = require("./notification.controller");

const router = express.Router();

router.use(authenticate);

router.get(
  "/",
  validate({ query: listQuery }),
  notificationController.list
);

router.get("/unread-count", notificationController.unreadCount);

router.post("/read-all", notificationController.markAllRead);

router.post(
  "/:id/read",
  validate({ params: notificationIdParams }),
  notificationController.markRead
);

module.exports = router;
