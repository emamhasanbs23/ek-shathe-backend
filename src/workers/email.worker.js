const { Worker } = require("bullmq");
const env = require("../config/env");
const { getMailer } = require("../config/mailer");
const { redisConnection } = require("../queues/redisConnection");
const {
  EMAIL_QUEUE_NAME,
  SEND_VERIFICATION_CODE,
  SEND_OTP_CODE,
} = require("../queues/email.queue");

const escapeHtml = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (ch) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        ch
      ]
  );

// Wording per OTP purpose; anything unknown falls back to signup wording.
const COPY = {
  VERIFY_EMAIL: {
    label: "verification code",
    ignore: "If you didn't sign up, you can ignore this email.",
  },
  RESET_PASSWORD: {
    label: "password reset code",
    ignore:
      "If you didn't ask to reset your password, you can ignore this email; your password won't change.",
  },
};

const buildOtpEmail = ({ name, code, ttlMinutes, purpose }) => {
  const copy = COPY[purpose] || COPY.VERIFY_EMAIL;
  const greeting = name ? `Hi ${name},` : "Hi,";
  const text = [
    greeting,
    "",
    `Your Ek-Shathe ${copy.label} is: ${code}`,
    "",
    `It expires in ${ttlMinutes} minutes. ${copy.ignore}`,
  ].join("\n");

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#222">
      <p>${escapeHtml(greeting)}</p>
      <p>Your Ek-Shathe ${copy.label} is:</p>
      <p style="font-size:32px;font-weight:bold;letter-spacing:8px;margin:24px 0">${escapeHtml(code)}</p>
      <p>It expires in ${Number(ttlMinutes)} minutes.</p>
      <p style="color:#888;font-size:12px">${escapeHtml(copy.ignore)}</p>
    </div>`;

  return {
    subject: `${code} is your Ek-Shathe ${copy.label}`,
    text,
    html,
  };
};

const processSendOtpCode = async (job) => {
  const { to, ...rest } = job.data;
  const message = buildOtpEmail(rest);
  await getMailer().sendMail({ from: env.mail.from, to, ...message });
};

const startEmailWorker = () => {
  const worker = new Worker(
    EMAIL_QUEUE_NAME,
    async (job) => {
      if (job.name === SEND_OTP_CODE || job.name === SEND_VERIFICATION_CODE) {
        await processSendOtpCode(job);
        return;
      }
      console.warn(`Unknown email job: ${job.name}`);
    },
    { connection: redisConnection() }
  );

  worker.on("failed", (job, err) => {
    console.error(
      `Email job ${job && job.id} failed:`,
      err && err.message ? err.message : err
    );
  });

  // Never log job.data here: it contains the OTP.
  worker.on("completed", (job) => {
    console.log(`Email job ${job.id} (${job.name}) sent`);
  });

  return worker;
};

module.exports = { startEmailWorker, buildOtpEmail };
