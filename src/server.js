const env = require("./config/env");
const sequelize = require("./config/database");
require("./models");
const { connectRedis } = require("./config/redis");
const { createApp } = require("./app");

const startServer = async () => {
  try {
    await sequelize.authenticate();
    console.log("Database connection established successfully.");

    await sequelize.sync({ alter: true });
    console.log("Database tables synchronized.");

    await connectRedis();

    const app = createApp();
    app.listen(env.port, () => {
      console.log(`Server listening on port ${env.port} (${env.nodeEnv})`);
    });
  } catch (error) {
    console.error("Unable to start server:", error);
    process.exit(1);
  }
};

startServer();
