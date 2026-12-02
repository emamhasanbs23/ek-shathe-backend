const notificationService = require("./notification.service");
const { sendSuccess } = require("../../common/response");

const list = async (req, res, next) => {
  try {
    const data = await notificationService.listForUser({
      userId: req.user.id,
      limit: req.query.limit,
      offset: req.query.offset,
    });
    return sendSuccess(res, data, 200);
  } catch (err) {
    return next(err);
  }
};

const unreadCount = async (req, res, next) => {
  try {
    const count = await notificationService.unreadCount(req.user.id);
    return sendSuccess(res, { count }, 200);
  } catch (err) {
    return next(err);
  }
};

const markRead = async (req, res, next) => {
  try {
    const data = await notificationService.markRead({
      userId: req.user.id,
      id: req.params.id,
    });
    return sendSuccess(res, data, 200, "Notification marked as read");
  } catch (err) {
    return next(err);
  }
};

const markAllRead = async (req, res, next) => {
  try {
    const data = await notificationService.markAllRead(req.user.id);
    return sendSuccess(res, data, 200, "All notifications marked as read");
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  list,
  unreadCount,
  markRead,
  markAllRead,
};
