#!/usr/bin/env bash
# Create the avatars bucket and allow public read (local/dev only).
set -euo pipefail

ENDPOINT="${S3_ENDPOINT:-http://localhost:9000}"
BUCKET="${S3_BUCKET:-ek-shathe-avatars}"
ACCESS_KEY="${S3_ACCESS_KEY_ID:-minioadmin}"
SECRET_KEY="${S3_SECRET_ACCESS_KEY:-minioadmin}"

echo "Waiting for MinIO at ${ENDPOINT}..."
for i in $(seq 1 30); do
  if curl -sf "${ENDPOINT}/minio/health/live" >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

docker run --rm --network host \
  --entrypoint /bin/sh \
  quay.io/minio/mc:latest \
  -c "
    mc alias set local '${ENDPOINT}' '${ACCESS_KEY}' '${SECRET_KEY}' &&
    mc mb --ignore-existing local/${BUCKET} &&
    mc anonymous set download local/${BUCKET} &&
    echo 'Bucket ${BUCKET} ready (public read)'
  "
