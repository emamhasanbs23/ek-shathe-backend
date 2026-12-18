const express = require("express");
const validate = require("../../common/validate");
const { authenticate } = require("../../middlewares/auth.middleware");
const {
  updateMeBody,
  uploadUrlBody,
  confirmAvatarBody,
  userIdParams,
} = require("./profile.validation");
const profileController = require("./profile.controller");

const router = express.Router();

// Signed PUT — no JWT; query HMAC authorizes the object key.
router.put(
  "/me/avatar/upload",
  express.raw({
    type: ["image/jpeg", "image/png", "image/webp", "application/octet-stream"],
    limit: "5mb",
  }),
  profileController.putAvatarUpload
);

router.use(authenticate);

router.get("/me", profileController.getMe);
router.patch(
  "/me",
  validate({ body: updateMeBody }),
  profileController.updateMe
);
router.post(
  "/me/avatar/upload-url",
  validate({ body: uploadUrlBody }),
  profileController.createAvatarUploadUrl
);
router.post(
  "/me/avatar/confirm",
  validate({ body: confirmAvatarBody }),
  profileController.confirmAvatar
);
router.get(
  "/:userId",
  validate({ params: userIdParams }),
  profileController.getById
);

module.exports = router;
