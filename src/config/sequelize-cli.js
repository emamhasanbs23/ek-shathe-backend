require("dotenv").config();

const commonConfig = {
  dialect: "postgres",
  logging: false,
  username: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
};

module.exports = {
  development: { ...commonConfig },
  test: {
    ...commonConfig,
    database: process.env.TEST_DB_NAME || process.env.DB_NAME,
  },
  production: { ...commonConfig },
};
