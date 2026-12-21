const { Queue } = require("bullmq");
const { queueRedisConnection } = require("./redisConnection");
const { addJobWithTimeout } = require("./addJobWithTimeout");

const EMAIL_QUEUE_NAME = "emails";
// Kept for jobs queued before password reset existed.
const SEND_VERIFICATION_CODE = "send-verification-code";
const SEND_OTP_CODE = "send-otp-code";

let queue;

const getEmailQueue = () => {
  if (!queue) {
    queue = new Queue(EMAIL_QUEUE_NAME, {
      connection: queueRedisConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 2000 },
        // Job data holds a plaintext OTP: don't keep it around in Redis.
        removeOnComplete: true,
        removeOnFail: { age: 60 * 60 },
      },
    });
    queue.on("error", (error) => {
      console.error(
        "Email queue error:",
        error && error.message ? error.message : error
      );
    });
  }
  return queue;
};

/**
 * Queues a one-time-code email ([purpose] picks the wording). Returns true
 * when queued, false if Redis is unavailable (callers decide whether that is
 * fatal).
 */
const enqueueOtpEmail = async ({ to, name, code, ttlMinutes, purpose }) => {
  try {
    await addJobWithTimeout(getEmailQueue(), SEND_OTP_CODE, {
      to,
      name,
      code,
      ttlMinutes,
      purpose,
    });
    return true;
  } catch (error) {
    console.error(
      "Failed to enqueue OTP email:",
      error && error.message ? error.message : error
    );
    return false;
  }
};

module.exports = {
  EMAIL_QUEUE_NAME,
  SEND_VERIFICATION_CODE,
  SEND_OTP_CODE,
  getEmailQueue,
  enqueueOtpEmail,
};
