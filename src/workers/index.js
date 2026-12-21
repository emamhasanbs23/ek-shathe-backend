require("../config/env");
const sequelize = require("../config/database");
require("../models");
const {
  startNotificationWorker,
  scheduleStartingSoonCron,
} = require("./notification.worker");
const { startEmailWorker } = require("./email.worker");

const start = async () => {
  try {
    await sequelize.authenticate();
    console.log("Worker database connection established.");

    startNotificationWorker();
    await scheduleStartingSoonCron();
    console.log("Notification worker running");

    startEmailWorker();
    console.log("Email worker running");
  } catch (error) {
    console.error("Unable to start worker:", error);
    process.exit(1);
  }
};

start();
