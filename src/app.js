const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const env = require("./config/env");
const errorHandler = require("./common/errorHandler");
const { setupSwagger } = require("./config/swagger");
const { generalLimiter } = require("./middlewares/rateLimit.middleware");
const authRoutes = require("./modules/auth/auth.routes");
const tripRoutes = require("./modules/trips/trip.routes");
const bookmarkRoutes = require("./modules/bookmarks/bookmark.routes");
const invitationRoutes = require("./modules/invitations/invitation.routes");
const expenseRoutes = require("./modules/expenses/expense.routes");
const expenseController = require("./modules/expenses/expense.controller");
const settlementRoutes = require("./modules/settlements/settlement.routes");
const settlementController = require("./modules/settlements/settlement.controller");
const notificationRoutes = require("./modules/notifications/notification.routes");
const profileRoutes = require("./modules/profiles/profile.routes");
const profileController = require("./modules/profiles/profile.controller");

const createApp = () => {
  const app = express();

  // One hop (e.g. ngrok) so rate limits see the real client IP.
  app.set("trust proxy", 1);

  app.use(helmet());
  app.use(
    cors({
      origin: env.corsOrigins,
    })
  );
  app.use(express.json({ limit: "100kb" }));

  app.get("/health", (req, res) => {
    res.status(200).json({ success: true, data: { status: "ok" } });
  });

  // Object CDN for phones on ngrok (CDN_BASE_URL=.../media)
  app.get("/media/*path", profileController.getMediaObject);

  app.use("/api", generalLimiter);

  setupSwagger(app);
  app.use("/api/v1/auth", authRoutes);
  // HMAC receipt PUT has no JWT. Mount before trip routes, which authenticate
  // every /trips/* path and would otherwise reject the signed upload.
  app.put(
    "/api/v1/trips/:tripId/expenses/receipt/upload",
    express.raw({
      type: [
        "image/jpeg",
        "image/png",
        "image/webp",
        "application/octet-stream",
      ],
      limit: "5mb",
    }),
    expenseController.putReceiptUpload
  );
  app.put(
    "/api/v1/trips/:tripId/settlements/:settlementId/proof/upload",
    express.raw({
      type: [
        "image/jpeg",
        "image/png",
        "image/webp",
        "application/octet-stream",
      ],
      limit: "5mb",
    }),
    settlementController.putProofUpload
  );
  app.use("/api/v1/trips", bookmarkRoutes);
  app.use("/api/v1/trips", invitationRoutes);
  app.use("/api/v1/trips", tripRoutes);
  app.use("/api/v1/trips/:tripId", expenseRoutes);
  app.use("/api/v1/trips/:tripId", settlementRoutes);
  app.use("/api/v1/notifications", notificationRoutes);
  app.use("/api/v1/profiles", profileRoutes);

  app.use(errorHandler);
  return app;
};

module.exports = { createApp };
