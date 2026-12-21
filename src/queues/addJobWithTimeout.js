const ENQUEUE_TIMEOUT_MS = 1500;

/**
 * Adds a BullMQ job, but gives up after ENQUEUE_TIMEOUT_MS so a down Redis
 * never stalls an HTTP request. Rejects on failure or timeout.
 */
const addJobWithTimeout = async (queue, name, data, opts) => {
  let timer;
  try {
    return await Promise.race([
      queue.add(name, data, opts),
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("Enqueue timed out")),
          ENQUEUE_TIMEOUT_MS
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
};

module.exports = { addJobWithTimeout, ENQUEUE_TIMEOUT_MS };
