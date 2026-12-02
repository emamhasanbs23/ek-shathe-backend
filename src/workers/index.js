require("dotenv").config();

const sequelize = require("../config/database");
require("../models");
const {
  startNotificationWorker,
  scheduleStartingSoonCron,
} = require("./notification.worker");

const start = async () => {
  try {
    await sequelize.authenticate();
    console.log("Worker database connection established.");

    await sequelize.sync({ alter: true });
    console.log("Worker database tables synchronized.");

    startNotificationWorker();
    await scheduleStartingSoonCron();
    console.log("Notification worker running");
  } catch (error) {
    console.error("Unable to start worker:", error);
    process.exit(1);
  }
};

start();
