const bookmarkService = require("./bookmark.service");
const { sendSuccess } = require("../../common/response");

const list = async (req, res, next) => {
  try {
    const data = await bookmarkService.listBookmarks(req.user.id);
    return sendSuccess(res, data, 200);
  } catch (err) {
    return next(err);
  }
};

const add = async (req, res, next) => {
  try {
    const { created, ...data } = await bookmarkService.addBookmark(
      req.user.id,
      req.params.tripId
    );
    return sendSuccess(res, data, created ? 201 : 200, "Trip saved");
  } catch (err) {
    return next(err);
  }
};

const remove = async (req, res, next) => {
  try {
    const data = await bookmarkService.removeBookmark(
      req.user.id,
      req.params.tripId
    );
    return sendSuccess(res, data, 200, "Trip removed from saved");
  } catch (err) {
    return next(err);
  }
};

module.exports = { list, add, remove };
