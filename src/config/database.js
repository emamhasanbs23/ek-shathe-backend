const { Sequelize } = require("sequelize");
const env = require("./env");

// This Sequelize instance is our app's connection to PostgreSQL.
// It holds host/db/user settings and is used by every model.
const sequelize = new Sequelize(env.db.name, env.db.user, env.db.password, {
  host: env.db.host,
  port: env.db.port,
  dialect: "postgres",
  // Verbose SQL in development; quieter elsewhere.
  logging: env.nodeEnv === "development" ? console.log : false,
});

module.exports = sequelize;
