const nodemailer = require("nodemailer");
const env = require("./env");

let transporter;

/** Lazily-built SMTP transport (Mailpit locally, any SMTP provider later). */
const getMailer = () => {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.mail.host,
      port: env.mail.port,
      secure: env.mail.secure,
      auth: env.mail.user
        ? { user: env.mail.user, pass: env.mail.pass }
        : undefined,
    });
  }
  return transporter;
};

module.exports = { getMailer };
