const express = require("express");
const validate = require("../../common/validate");
const { authenticate } = require("../../middlewares/auth.middleware");
const { tripIdParams } = require("../trips/trip.validation");
const bookmarkController = require("./bookmark.controller");

// Mounted at /api/v1/trips ahead of the trip router so `/bookmarks` isn't
// read as a `:tripId`. Auth is per route: other /trips paths fall through.
const router = express.Router();

router.get("/bookmarks", authenticate, bookmarkController.list);
router.put(
  "/:tripId/bookmark",
  authenticate,
  validate({ params: tripIdParams }),
  bookmarkController.add
);
router.delete(
  "/:tripId/bookmark",
  authenticate,
  validate({ params: tripIdParams }),
  bookmarkController.remove
);

module.exports = router;
