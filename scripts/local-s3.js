/**
 * Local S3-compatible server (s3rver) for avatar uploads when Docker MinIO
 * images cannot be pulled. Same env as MinIO: port 9000, bucket ek-shathe-avatars.
 *
 *   npm run s3:local
 */
const path = require("path");
const fs = require("fs");
const S3rver = require("s3rver");

const port = Number(process.env.S3_PORT) || 9000;
const bucket = process.env.S3_BUCKET || "ek-shathe-avatars";
const directory = path.join(__dirname, "..", ".s3rver");

fs.mkdirSync(directory, { recursive: true });

const server = new S3rver({
  port,
  address: "0.0.0.0",
  silent: false,
  directory,
  configureBuckets: [{ name: bucket }],
  allowMismatchedSignatures: true,
});

server
  .run()
  .then(() => {
    console.log(`Local S3 (s3rver) listening on http://localhost:${port}`);
    console.log(`Bucket: ${bucket}`);
    console.log(
      `CDN_BASE_URL example: http://localhost:${port}/${bucket}`
    );
  })
  .catch((err) => {
    console.error("Failed to start local S3:", err);
    process.exit(1);
  });
