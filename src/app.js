const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const errorHandler = require("./common/errorHandler");
const { setupSwagger } = require("./config/swagger");
const { generalLimiter } = require("./middlewares/rateLimit.middleware");
const authRoutes = require("./modules/auth/auth.routes");
const tripRoutes = require("./modules/trips/trip.routes");
const expenseRoutes = require("./modules/expenses/expense.routes");
const settlementRoutes = require("./modules/settlements/settlement.routes");
const notificationRoutes = require("./modules/notifications/notification.routes");

const parseCorsOrigins = (value) => {
  if (!value || typeof value !== "string") return [];
  return value
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
};

const createApp = () => {
  const app = express();

  // One hop (e.g. ngrok) so rate limits see the real client IP.
  app.set("trust proxy", 1);

  app.use(helmet());
  app.use(
    cors({
      origin: parseCorsOrigins(process.env.CORS_ORIGINS),
    })
  );
  app.use(express.json({ limit: "100kb" }));

  app.get("/health", (req, res) => {
    res.status(200).json({ success: true, data: { status: "ok" } });
  });

  app.use("/api", generalLimiter);

  setupSwagger(app);
  app.use("/api/v1/auth", authRoutes);
  app.use("/api/v1/trips", tripRoutes);
  app.use("/api/v1/trips/:tripId", expenseRoutes);
  app.use("/api/v1/trips/:tripId", settlementRoutes);
  app.use("/api/v1/notifications", notificationRoutes);

  app.use(errorHandler);
  return app;
};

module.exports = { createApp };
