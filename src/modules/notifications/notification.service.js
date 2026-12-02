const { Op } = require("sequelize");
const { Notification } = require("../../models");
const AppError = require("../../common/AppError");

const toNotificationDto = (row) => {
  const plain = typeof row.toJSON === "function" ? row.toJSON() : row;
  return {
    id: plain.id,
    userId: plain.userId,
    tripId: plain.tripId,
    type: plain.type,
    title: plain.title,
    body: plain.body,
    readAt: plain.readAt ?? null,
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
};

const listForUser = async ({ userId, limit = 50, offset = 0 }) => {
  const rows = await Notification.findAll({
    where: { userId },
    order: [["createdAt", "DESC"]],
    limit,
    offset,
  });
  return rows.map(toNotificationDto);
};

const unreadCount = async (userId) =>
  Notification.count({
    where: { userId, readAt: { [Op.is]: null } },
  });

const markRead = async ({ userId, id }) => {
  const row = await Notification.findOne({ where: { id, userId } });
  if (!row) {
    throw new AppError("Notification not found", 404);
  }
  if (!row.readAt) {
    await row.update({ readAt: new Date() });
  }
  return toNotificationDto(row);
};

const markAllRead = async (userId) => {
  const [updated] = await Notification.update(
    { readAt: new Date() },
    { where: { userId, readAt: { [Op.is]: null } } }
  );
  return { updated };
};

module.exports = {
  listForUser,
  unreadCount,
  markRead,
  markAllRead,
  toNotificationDto,
};
