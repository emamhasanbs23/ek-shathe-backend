const { S3Client } = require("@aws-sdk/client-s3");
const env = require("./env");

const getS3Config = () => ({ ...env.s3 });

const createClient = (endpoint) => {
  const cfg = getS3Config();
  const client = new S3Client({
    region: cfg.region,
    endpoint,
    forcePathStyle: cfg.forcePathStyle,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
    // Avoid embedding CRC32 checksum query params that break mobile/s3rver PUTs.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });

  // s3rver virtual-host parsing: Host "s3" / host.docker.internal → fake bucket.
  // Dial the Compose hostname, but send Host: localhost:port.
  try {
    const url = new URL(endpoint);
    const hostname = url.hostname;
    if (hostname && hostname !== "localhost" && hostname !== "127.0.0.1") {
      const localHost = `localhost:${url.port || 9000}`;
      client.middlewareStack.add(
        (next) => async (args) => {
          if (args.request && args.request.headers) {
            args.request.headers.host = localHost;
          }
          return next(args);
        },
        { step: "build", name: "rewriteHostForS3rver", priority: "low" }
      );
    }
  } catch {
    // ignore invalid endpoint — caller will fail on first request
  }

  return client;
};

let internalClient;
let publicClient;

/** Server-side ops (HeadObject, PutObject, etc.) — Compose service `s3` or localhost */
const getS3Client = () => {
  if (!internalClient) {
    internalClient = createClient(getS3Config().endpoint);
  }
  return internalClient;
};

/**
 * Presign uploads for mobile — host in the URL must be reachable from the phone.
 * Uses S3_PUBLIC_ENDPOINT when set (LAN IP / ngrok), else S3_ENDPOINT.
 */
const getS3PublicClient = () => {
  if (!publicClient) {
    const cfg = getS3Config();
    publicClient = createClient(cfg.publicEndpoint || cfg.endpoint);
  }
  return publicClient;
};

const buildPublicUrl = (objectKey) => {
  if (!objectKey) return null;
  const { cdnBaseUrl } = getS3Config();
  return `${cdnBaseUrl}/${objectKey}`;
};

const buildAvatarUrl = buildPublicUrl;

module.exports = {
  getS3Config,
  getS3Client,
  getS3PublicClient,
  buildAvatarUrl,
  buildPublicUrl,
};
