const { Trip, TripBookmark } = require("../../models");
const AppError = require("../../common/AppError");
const { toTripDto, countActiveMembers } = require("../trips/trip.service");

/**
 * The user's saved trips, newest bookmark first, in the same shape as the
 * other trip lists (live status, member count and seats). Trips in any
 * status are kept so the user can still find a trip that started or ended.
 */
const listBookmarks = async (userId) => {
  const bookmarks = await TripBookmark.findAll({
    where: { userId },
    include: [{ model: Trip, as: "trip", required: true }],
    order: [["createdAt", "DESC"]],
  });

  const result = [];
  for (const bookmark of bookmarks) {
    const memberCount = await countActiveMembers(bookmark.tripId);
    result.push({
      ...toTripDto(bookmark.trip, memberCount),
      bookmarkedAt: bookmark.createdAt,
    });
  }
  return result;
};

/** Idempotent: saving an already-saved trip is a no-op. */
const addBookmark = async (userId, tripId) => {
  const trip = await Trip.findByPk(tripId, { attributes: ["id"] });
  if (!trip) throw new AppError("Trip not found", 404);

  const [, created] = await TripBookmark.findOrCreate({
    where: { userId, tripId },
  });
  return { tripId: Number(tripId), bookmarked: true, created };
};

/** Idempotent: removing a trip that isn't saved still succeeds. */
const removeBookmark = async (userId, tripId) => {
  await TripBookmark.destroy({ where: { userId, tripId } });
  return { tripId: Number(tripId), bookmarked: false };
};

module.exports = { listBookmarks, addBookmark, removeBookmark };
