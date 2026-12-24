# Ek-Shathe Backend

REST API for **Ek-Shathe** (Bengali: _doing something together_), a trip discovery and shared-expense platform. Users create or discover trips, request to join, record shared expenses during the trip, and settle up at the end with the fewest practical payments.

The Flutter client lives in the sibling repo `ek_shathe_mobile` and ships as **SafarNama** (formerly Cholo-Mile).

|                |                                                                      |
| -------------- | -------------------------------------------------------------------- |
| Runtime        | Node.js 22, JavaScript (CommonJS)                                    |
| Framework      | Express 5                                                            |
| Database       | PostgreSQL 17 + Sequelize 6 (migrations via `sequelize-cli`)         |
| Cache / queues | Redis 7, `redis` client (cache), BullMQ + ioredis (jobs)             |
| Auth           | bcrypt, JWT access + rotating refresh tokens, email OTP              |
| Storage        | S3 API (`@aws-sdk/client-s3`), local `s3rver` / MinIO in development |
| Email          | Nodemailer → Mailpit locally, any SMTP in production                 |
| Security       | Helmet, CORS allow-list, `express-rate-limit`, Joi validation        |
| Docs / testing | OpenAPI 3 + Swagger UI at `/api-docs`, Postman collection            |
| Containers     | Docker, Docker Compose                                               |

---

## Contents

- [Features](#features)
- [Architecture](#architecture)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [Scripts](#scripts)
- [API overview](#api-overview)
- [Domain rules](#domain-rules)
- [Data model](#data-model)
- [Background jobs](#background-jobs)
- [Security](#security)
- [Caching](#caching)
- [Avatars (S3 + CDN)](#avatars-s3--cdn)
- [Database migrations](#database-migrations)
- [API documentation and Postman](#api-documentation-and-postman)
- [Troubleshooting](#troubleshooting)
- [Known limitations / roadmap](#known-limitations--roadmap)

---

## Features

- **Accounts**: register, email verification by 6-digit OTP, login, refresh-token rotation with reuse detection, logout, forgot/reset password.
- **Profiles**: view/update name; avatar upload through presigned S3 URLs with a CDN-style public URL.
- **Trips**: create (the organizer becomes a member automatically), discover open trips with keyword and date-range filters, my trips, trip detail.
- **Membership**: join requests, organizer accept/reject with capacity enforced under a row lock, member list.
- **Invitations**: the organizer searches users by name or email (emails masked), invites them, and can withdraw a pending invitation; the invitee accepts (joins under a row lock) or declines. Every step notifies the other side.
- **Lifecycle**: `OPEN → STARTED → SETTLING → COMPLETED`, or `OPEN → CANCELLED`.
- **Expenses**: `SHARED` (equal split across chosen members) or `PERSONAL`; optional receipt/screenshot upload; edit/delete by the creator or organizer; integer **poisha** money.
- **Balances**: derived live from the ledger (paid − owed, always zero-sum).
- **Settlement**: snapshot of balances plus greedy debt simplification into payment instructions; payer marks paid, receiver confirms; the trip completes only when every payment is confirmed.
- **Notifications**: in-app feed produced by a BullMQ worker for trip, invitation, expense and payment events, plus a daily "starting soon" reminder.
- **Bookmarks**: idempotent save/unsave trips.

---

## Architecture

```
 Flutter app (SafarNama)
        │  HTTPS, Authorization: Bearer <JWT>
        ▼
 ┌───────────────────────── Express API (src/server.js) ─────────────────────────┐
 │ helmet → cors → json(100kb) → rate limit → routes → validate → controller     │
 │                                                     → service → Sequelize     │
 │                                  errorHandler → { success:false, message }    │
 └──────┬───────────────────────┬────────────────────────┬───────────────────────┘
        │                       │                        │
   PostgreSQL              Redis                    S3 (s3rver/MinIO/AWS)
 (source of truth)   cache + BullMQ queues           avatar objects
                            │
                            ▼
              Worker (src/workers/index.js)
        notifications → notifications table
        emails        → SMTP (Mailpit locally)
        daily cron    → "trip starting soon"
```

**Request layers** (each feature in `src/modules/<feature>/`):

| Layer             | Responsibility                                                           |
| ----------------- | ------------------------------------------------------------------------ |
| `*.routes.js`     | URL + middleware chain (`authenticate`, `validate`, limiter)             |
| `*.validation.js` | Joi schemas for `params` / `query` / `body`                              |
| `*.controller.js` | Read the request, call the service, respond with `sendSuccess`           |
| `*.service.js`    | Business rules, transactions, row locks, cache invalidation, job enqueue |
| `src/models`      | Sequelize models + associations (`models/index.js`)                      |

**Principles**

- PostgreSQL is the source of truth. Redis is optional for the API: if it is down, reads fall back to the database and enqueues fail fast.
- Multi-row writes use managed Sequelize transactions; contested rows are locked with `SELECT … FOR UPDATE`.
- The caller's identity always comes from the verified JWT (`req.user.id`), never from the request body.
- Money is `BIGINT` poisha in the database, `BigInt` in code, and a **string** in JSON.

---

## Project structure

```
ek-shathe-backend/
├── src/
│   ├── app.js                  # Express app: middleware, routers, error handler
│   ├── server.js               # Boot: DB auth → Redis connect → listen on 0.0.0.0
│   ├── common/                 # AppError, errorHandler, response envelope, validate()
│   ├── config/                 # env (validated), database, redis, s3, mailer, swagger, sequelize-cli
│   ├── docs/openapi.yaml       # OpenAPI 3 spec served at /api-docs
│   ├── middlewares/            # auth (JWT), rate limiters
│   ├── migrations/             # sequelize-cli migrations
│   ├── models/                 # Sequelize models + associations
│   ├── modules/
│   │   ├── auth/               # register, login, OTP, refresh, reset
│   │   ├── profiles/           # me, avatar upload/confirm, public profile
│   │   ├── trips/              # trips, join requests, members, status
│   │   ├── invitations/        # invite picker search, invite, withdraw, accept, decline
│   │   ├── bookmarks/          # saved trips
│   │   ├── expenses/           # expenses + balances
│   │   ├── settlements/        # generate, mark-paid, confirm
│   │   └── notifications/      # feed, unread count, mark read
│   ├── queues/                 # BullMQ queues + fail-fast enqueue helpers
│   ├── workers/                # notification + email workers, daily cron
│   ├── utils/                  # money, balances, cache, jwt, password, token hash, trip access
│   └── seeders/
├── scripts/
│   ├── local-s3.js             # local S3 (s3rver) on :9000
│   └── setup-minio-bucket.sh
├── postman/                    # collection + local environment
├── compose.yaml                # api, worker, postgres, redis, s3, mailpit
├── docker-compose.minio.yml    # optional MinIO alternative
├── Dockerfile
├── .sequelizerc
└── .env.example
```

---

## Getting started

### Prerequisites

- Node.js 22+ and npm
- Docker Desktop (for Compose), or local PostgreSQL 17 + Redis 7
- Optional: [ngrok](https://ngrok.com/) to reach the API from a physical phone

### Option A: everything in Docker (recommended)

```bash
cp .env.example .env              # then edit DB_PASSWORD and the JWT secrets
docker compose up -d --build      # api, worker, postgres, redis, s3, mailpit
npm install                       # for the migration CLI on the host
npm run migrate                   # runs against Compose Postgres on localhost:5433
```

| Service                  | URL                            |
| ------------------------ | ------------------------------ |
| API                      | http://localhost:5050          |
| Health                   | http://localhost:5050/health   |
| Swagger UI               | http://localhost:5050/api-docs |
| Mailpit (OTP emails)     | http://localhost:8025          |
| Local S3                 | http://localhost:9000          |
| Postgres (DBeaver, psql) | `localhost:5433`               |

Inside Compose the API reaches other services by name (`postgres:5432`, `redis:6379`, `s3:9000`, `mailpit:1025`); `compose.yaml` overrides those variables for you.

### Option B: API on the host, dependencies in Docker

```bash
cp .env.example .env
docker compose up -d postgres redis s3 mailpit
npm install
npm run migrate
npm run dev          # API with nodemon (terminal 1)
npm run worker       # BullMQ worker (terminal 2): needed for notifications and OTP emails
```

### Testing from a phone

The dev flavor of the app points at an ngrok tunnel. `docker compose up -d` starts it as the `ngrok` service; set `NGROK_AUTHTOKEN` (and optionally `NGROK_URL`) in `.env`. Inspect requests at http://localhost:4040. Stop any host-run `ngrok` first, since a domain allows only one tunnel.

Without Compose (`npm run dev`), run it on the host instead:

```bash
ngrok http 5050 --url https://YOUR_NGROK_HOST
```

Set `PUBLIC_API_BASE_URL` to the ngrok URL and `CDN_BASE_URL` to `<ngrok-url>/media`, so avatar uploads and reads go through the API instead of a LAN-only S3 address.

---

## Configuration

All configuration is read and validated in `src/config/env.js`. Startup **fails** if any required variable is missing. See `.env.example` for the full list with comments.

| Variable                                                                                        | Required | Default                                   | Purpose                                                   |
| ----------------------------------------------------------------------------------------------- | -------- | ----------------------------------------- | --------------------------------------------------------- |
| `NODE_ENV`                                                                                      |          | `development`                             | Enables SQL logging in development                        |
| `PORT`                                                                                          |          | `5050`                                    | HTTP port                                                 |
| `DB_HOST` / `DB_PORT` / `DB_NAME` / `DB_USER` / `DB_PASSWORD`                                   | ✅       |                                           | PostgreSQL connection                                     |
| `POSTGRES_PORT`                                                                                 |          | `5433`                                    | Host port published by Compose Postgres                   |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET`                                                      | ✅       |                                           | Separate HS256 secrets (32+ random chars)                 |
| `JWT_ACCESS_EXPIRES_IN` / `JWT_REFRESH_EXPIRES_IN`                                              |          | `15m` / `7d`                              | Token lifetimes                                           |
| `CORS_ORIGINS`                                                                                  |          | empty                                     | Comma-separated browser origins (mobile apps ignore CORS) |
| `REDIS_URL`                                                                                     |          | `redis://localhost:6379`                  | Cache + queues                                            |
| `S3_ENDPOINT` / `S3_PUBLIC_ENDPOINT`                                                            |          | `http://localhost:9000`                   | Server-side vs phone-reachable S3 host                    |
| `S3_REGION` / `S3_BUCKET` / `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` / `S3_FORCE_PATH_STYLE` |          | s3rver defaults                           | Object storage                                            |
| `S3_UPLOAD_EXPIRES_SECONDS`                                                                     |          | `300`                                     | Upload URL lifetime                                       |
| `PUBLIC_API_BASE_URL`                                                                           |          | empty                                     | When set (ngrok), uploads go through the API              |
| `CDN_BASE_URL`                                                                                  |          | `http://localhost:9000/ek-shathe-avatars` | Base for public `avatarUrl`                               |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` / `SMTP_USER` / `SMTP_PASS` / `MAIL_FROM`             |          | Mailpit                                   | Outgoing email                                            |
| `OTP_SECRET`                                                                                    |          | `JWT_ACCESS_SECRET`                       | HMAC key for stored OTP codes                             |
| `OTP_TTL_MINUTES` / `OTP_MAX_ATTEMPTS` / `OTP_RESEND_COOLDOWN_SECONDS`                          |          | `10` / `5` / `60`                         | OTP policy                                                |
| `PASSWORD_RESET_TOKEN_TTL_MINUTES`                                                              |          | `10`                                      | Reset-token lifetime                                      |

> Never commit `.env`. Only `.env.example` (placeholders) is tracked.

---

## Scripts

| Command                                   | What it does                          |
| ----------------------------------------- | ------------------------------------- |
| `npm run dev` / `npm run start:dev`       | Start the API with nodemon            |
| `npm start`                               | Start the API (`node src/server.js`)  |
| `npm run worker`                          | Start the BullMQ workers + daily cron |
| `npm run migrate`                         | Apply pending migrations              |
| `npm run migrate:status`                  | Show applied/pending migrations       |
| `npm run migrate:undo`                    | Revert the last migration             |
| `npm run migrate:generate -- <name>`      | Create a new migration file           |
| `npm run s3:local`                        | Run local S3 (s3rver) without Docker  |
| `npm run format` / `npm run format:check` | Prettier                              |

---

## API overview

Base path: **`/api/v1`**. All routes except auth and the signed avatar/receipt/proof PUTs need `Authorization: Bearer <accessToken>`.

**Response envelope**

```json
{ "success": true,  "data": { ... }, "message": "optional" }
{ "success": false, "message": "Trip is full", "errors": [], "code": "OPTIONAL_CODE" }
```

Machine-readable `code` values the app reacts to include `EMAIL_NOT_VERIFIED`, `EMAIL_ALREADY_VERIFIED`, `INVALID_OTP`, `OTP_ATTEMPTS_EXCEEDED`, `OTP_COOLDOWN`, `EMAIL_UNAVAILABLE` and `INVALID_RESET_TOKEN`.

### Auth: `/api/v1/auth`

| Method | Path                   | Notes                                                           |
| ------ | ---------------------- | --------------------------------------------------------------- |
| POST   | `/register`            | Creates the user and emails a code. Returns the user, no tokens |
| POST   | `/verify-email`        | Correct code → user + tokens                                    |
| POST   | `/resend-verification` | 60 s cooldown; quiet success for unknown emails                 |
| POST   | `/login`               | Tokens. `403 EMAIL_NOT_VERIFIED` if unverified                  |
| POST   | `/refresh`             | Rotates the refresh token; reuse revokes all sessions           |
| POST   | `/logout`              | Revokes the given refresh token                                 |
| POST   | `/forgot-password`     | Emails a reset code                                             |
| POST   | `/verify-reset-code`   | Code → short-lived `resetToken`                                 |
| POST   | `/reset-password`      | Sets the password, revokes every session                        |

### Profiles: `/api/v1/profiles`

| Method | Path                    | Notes                                                     |
| ------ | ----------------------- | --------------------------------------------------------- |
| GET    | `/me`                   | Current profile with `avatarUrl`                          |
| PATCH  | `/me`                   | Update name                                               |
| POST   | `/me/avatar/upload-url` | `{ contentType }` → `{ uploadUrl, objectKey, publicUrl }` |
| PUT    | `/me/avatar/upload`     | HMAC-signed upload (no JWT), max 5 MB, JPEG/PNG/WebP      |
| POST   | `/me/avatar/confirm`    | Verifies the object exists, saves it to the profile       |
| GET    | `/:userId`              | Public profile                                            |

### Trips: `/api/v1/trips`

| Method       | Path                                       | Who                                                                 |
| ------------ | ------------------------------------------ | ------------------------------------------------------------------- |
| POST         | `/`                                        | Any user (becomes the organizer)                                    |
| GET          | `/mine?q=`                                 | Trips I'm an active member of                                       |
| GET          | `/discover?q=&from=&to=`                   | Open trips with free seats that I haven't joined                    |
| GET          | `/:tripId`                                 | Trip detail (`memberCount`, `seatsLeft`)                            |
| POST         | `/:tripId/join-requests`                   | Request to join (`OPEN` and not full)                               |
| GET          | `/:tripId/join-requests?status=`           | Organizer                                                           |
| GET          | `/:tripId/join-requests/me`                | My latest request                                                   |
| POST         | `/:tripId/join-requests/:requestId/accept` | Organizer (capacity-locked)                                         |
| POST         | `/:tripId/join-requests/:requestId/reject` | Organizer                                                           |
| GET          | `/:tripId/members`                         | Active members                                                      |
| PATCH        | `/:tripId/status`                          | Organizer: `STARTED` (≥2 members) or `CANCELLED`                    |
| POST         | `/:tripId/complete`                        | Organizer: `SETTLING` → `COMPLETED` once all payments are confirmed |
| GET          | `/bookmarks`                               | My saved trips                                                      |
| PUT / DELETE | `/:tripId/bookmark`                        | Save / unsave (idempotent)                                          |

### Invitations: `/api/v1/trips/:tripId`

Mounted ahead of the trip router (`app.js`), with auth on each route so unrelated `/trips` paths fall through.

| Method | Path                                 | Who                                                                                                                                                                                                          |
| ------ | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/invitable-users?q=`                | Organizer. Name or email match (min 2 chars, max 20 results); skips members and people with a pending join request; masked emails (`j***@gmail.com`); `invitationStatus: PENDING` for people already invited |
| POST   | `/invitations`                       | Organizer. Body `{ "userId": 41 }`; trip `OPEN` and not full                                                                                                                                                 |
| GET    | `/invitations?status=`               | Organizer. `PENDING` / `ACCEPTED` / `DECLINED` / `CANCELLED`                                                                                                                                                 |
| GET    | `/invitations/me`                    | The caller's pending invitation to this trip, or `null`                                                                                                                                                      |
| DELETE | `/invitations/:invitationId`         | Organizer withdraws a pending invitation (→ `CANCELLED`)                                                                                                                                                     |
| POST   | `/invitations/:invitationId/accept`  | Invitee: becomes a member (capacity-locked); returns the invitation + updated seat counts                                                                                                                    |
| POST   | `/invitations/:invitationId/decline` | Invitee (→ `DECLINED`)                                                                                                                                                                                       |

### Expenses and balances: `/api/v1/trips/:tripId`

| Method | Path                   | Notes                                                                     |
| ------ | ---------------------- | ------------------------------------------------------------------------- |
| POST   | `/expenses`                      | Active member, trip `STARTED`, ledger unlocked. Optional `receiptObjectKey` |
| POST   | `/expenses/receipt/upload-url`   | `{ contentType }` → `{ uploadUrl, objectKey, publicUrl }`                   |
| PUT    | `/expenses/receipt/upload`       | HMAC-signed upload (no JWT), max 5 MB, JPEG/PNG/WebP                        |
| GET    | `/expenses`                      | Active members; includes `receiptUrl` when a receipt was attached           |
| GET    | `/expenses/:expenseId`           | Active members                                                              |
| PATCH  | `/expenses/:expenseId`           | Creator or organizer; changing the split needs `amount`, `paidBy`, `type`   |
| DELETE | `/expenses/:expenseId`           | Creator or organizer                                                        |
| GET    | `/balances`                      | `totalPaid`, `totalOwed`, `net` per member                                  |

Create body:

```json
{
  "title": "Dinner",
  "amount": "150000",
  "paidBy": 7,
  "type": "SHARED",
  "participantUserIds": [7, 9, 12],
  "category": "Food",
  "receiptObjectKey": "receipts/3/7/uuid.jpg"
}
```

`amount` is in **poisha**: `"150000"` = ৳1,500.00.

Receipts are optional. Upload first (`POST .../expenses/receipt/upload-url`, then PUT the bytes), then pass the returned `objectKey` as `receiptObjectKey` when creating the expense. Omit it to create an expense with no picture. Responses expose `receiptUrl = CDN_BASE_URL + "/" + receipt_key`.

### Settlements: `/api/v1/trips/:tripId`

| Method | Path                                   | Who                                                                 |
| ------ | -------------------------------------- | ------------------------------------------------------------------- |
| POST   | `/settlements`                         | Organizer, trip `STARTED` → snapshot + transfers, trip → `SETTLING` |
| GET    | `/settlements`                         | Active members (`null` if none yet)                                 |
| POST   | `/settlements/:settlementId/proof/upload-url` | Assigned payer; `{ contentType }` → `{ uploadUrl, objectKey, publicUrl }` |
| PUT    | `/settlements/:settlementId/proof/upload`     | HMAC-signed upload (no JWT), max 5 MB, JPEG/PNG/WebP                      |
| POST   | `/settlements/:settlementId/mark-paid`        | Assigned payer: `PENDING → MARKED_PAID`. Optional `{ proofObjectKey }`    |
| POST   | `/settlements/:settlementId/confirm`          | Assigned receiver: `MARKED_PAID → CONFIRMED`                              |

### Notifications: `/api/v1/notifications`

| Method | Path                  |
| ------ | --------------------- |
| GET    | `/?limit=50&offset=0` |
| GET    | `/unread-count`       |
| POST   | `/:id/read`           |
| POST   | `/read-all`           |

### Other

| Method | Path        |                                             |
| ------ | ----------- | ------------------------------------------- |
| GET    | `/health`   | Liveness                                    |
| GET    | `/api-docs` | Swagger UI                                  |
| GET    | `/media/*`  | Streams avatar, receipt, and payment-proof objects (local CDN stand-in) |

---

## Domain rules

| Rule                                                                                                                                                                                                            | Where                                      |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Capacity ≥ 2; `startDate` not before today (UTC); `endDate ≥ startDate`; `origin` required                                                                                                                      | `trips/trip.validation.js`                 |
| Join only while `OPEN`, not full, not already a member, no pending request                                                                                                                                      | `trip.service.js → createJoinRequest`      |
| Accept locks the Trip and JoinRequest rows, re-checks capacity, then creates the member and updates the request atomically; a pending invitation for the same user is marked `ACCEPTED` in the same transaction | `trip.service.js → acceptJoinRequest`      |
| Invite only while `OPEN` and not full; not yourself, not a member, not someone with a pending join request or invitation (409 otherwise)                                                                        | `invitation.service.js → createInvitation` |
| At most one `PENDING` invitation per (trip, user), enforced by a partial unique index; a lost race maps to 409                                                                                                  | migration `create-trip-invitations`        |
| Accepting an invitation locks the Trip and invitation rows, re-checks status and capacity, creates the member, and closes any pending join request for that user                                                | `invitation.service.js → acceptInvitation` |
| Only the organizer lists, invites and withdraws; only the invitee accepts or declines (the row is looked up by `id` **and** `invitedUserId`)                                                                    | `invitation.service.js`                    |
| Start needs ≥ 2 active members; only `OPEN` trips change status                                                                                                                                                 | `trip.service.js → updateTripStatus`       |
| Expenses only while `STARTED` and before settlement (ledger lock)                                                                                                                                               | `utils/tripAccess.util.js`                 |
| Payer and participants must be active members                                                                                                                                                                   | `utils/tripAccess.util.js`                 |
| Equal split: remainder poisha go to the lowest user IDs, so shares always sum exactly                                                                                                                           | `utils/money.util.js → equalSplitShares`   |
| Balances: `net = paid − owed`; the sum is always 0                                                                                                                                                              | `utils/balance.util.js`                    |
| Transfers: greedy match of largest debtor ↔ largest creditor                                                                                                                                                    | `settlement.service.js → buildTransfers`   |
| Complete only when every payment is `CONFIRMED`                                                                                                                                                                 | `trip.service.js → completeTrip`           |

---

## Data model

| Table                  | Key columns / constraints                                                                                                                                                                                                             |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users`                | `email` UNIQUE, `passwordHash`, `avatar_key`, `email_verified_at`                                                                                                                                                                     |
| `refresh_tokens`       | `tokenHash` UNIQUE (SHA-256), `expiresAt`, `revokedAt`                                                                                                                                                                                |
| `otp_codes`            | UNIQUE (`user_id`, `purpose`), HMAC `code_hash`, `attempts`, `expires_at`                                                                                                                                                             |
| `trips`                | `organizer_id`, `origin`, `destination`, dates, `capacity`, `status`                                                                                                                                                                  |
| `trip_members`         | UNIQUE (`trip_id`, `user_id`), `role`, `status`, `joined_at`                                                                                                                                                                          |
| `join_requests`        | `status` (`PENDING` / `ACCEPTED` / `REJECTED`), `decided_by`, `decided_at`                                                                                                                                                            |
| `trip_invitations`     | `trip_id`, `invited_user_id`, `invited_by`, `status` (`PENDING` / `ACCEPTED` / `DECLINED` / `CANCELLED`), `decided_at`; partial UNIQUE (`trip_id`, `invited_user_id`) WHERE `status = 'PENDING'`; index (`invited_user_id`, `status`) |
| `trip_bookmarks`       | UNIQUE (`user_id`, `trip_id`)                                                                                                                                                                                                         |
| `expenses`             | `amount` BIGINT, `type`, `paid_by`, `created_by`, `status`, optional `receipt_key`                                                                                                                                                     |
| `expense_participants` | UNIQUE (`expense_id`, `user_id`), `share_amount` BIGINT                                                                                                                                                                               |
| `settlement_snapshots` | `balances_json`, `generated_by`, `status`                                                                                                                                                                                             |
| `settlements`          | `from_user_id`, `to_user_id`, `amount` BIGINT                                                                                                                                                                                         |
| `settlement_payments`  | `settlement_id` UNIQUE, `status`, `marked_paid_at`, `confirmed_at`, optional `proof_key`                                                                                                                                               |
| `notifications`        | indexes (`user_id`, `createdAt`) and (`user_id`, `read_at`)                                                                                                                                                                           |

---

## Background jobs

Run with `npm run worker` (or the `worker` service in Compose). Without it, the API still works, but no notifications are created and no OTP emails are sent.

| Queue           | Job                       | Produced by                                                         | Effect                                                                |
| --------------- | ------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `notifications` | `create-notifications`    | Trip, invitation, expense and settlement services, **after commit** | Inserts one `notifications` row per recipient (the actor is excluded) |
| `notifications` | `trip-starting-soon-cron` | Repeatable job, daily at 09:00                                      | Notifies members of `OPEN` trips starting within 24 h                 |
| `emails`        | `send-otp-code`           | `otp.service.js`                                                    | Sends the verification / reset code via SMTP                          |

**Notification types and who receives them** (`workers/notification.worker.js`):

| Type                                                                                                                        | Recipients                            |
| --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `JOIN_REQUESTED`, `INVITATION_ACCEPTED`, `INVITATION_DECLINED`                                                              | The organizer                         |
| `JOIN_ACCEPTED`, `JOIN_REJECTED`, `INVITATION_RECEIVED`, `INVITATION_CANCELLED`, `PAYMENT_MARKED_PAID`, `PAYMENT_CONFIRMED` | One target user (`meta.targetUserId`) |
| `TRIP_STARTED`, `TRIP_SETTLING`, `TRIP_COMPLETED`, `EXPENSE_CREATED`, `TRIP_STARTING_SOON`                                  | Every active member                   |

The `type` column is a plain string, so a new type needs worker copy and recipients but no migration.

Notification jobs retry 3 times with exponential backoff. The API's producer connection **fails fast** (no offline queue, 2 s connect timeout, 1.5 s enqueue timeout), so a Redis outage never hangs a request. Notification enqueue failures are logged; OTP enqueue failures return `503 EMAIL_UNAVAILABLE`.

---

## Security

- **Passwords**: bcrypt, 12 rounds; generic "Invalid email or password".
- **Tokens**: HS256 pinned on sign and verify; separate access/refresh secrets; refresh tokens stored as SHA-256 hashes, rotated on every refresh; reuse of a revoked token revokes all of the user's sessions.
- **OTP**: `crypto.randomInt`; HMAC-SHA256 bound to user + purpose; constant-time compare; 5 attempts; 10-minute TTL; 60 s resend cooldown; row lock against parallel guesses; no account probing.
- **Reset token**: separate derived key and `audience`; tied to the current password hash, so it works once.
- **Authorization**: organizer/member/payer/receiver checks in services; child resources are always looked up within their trip (IDOR protection).
- **Hardening**: Helmet, CORS allow-list, JSON limit 100 kB, `trust proxy = 1`, rate limits:

| Limiter | Scope                                                    | Limit             |
| ------- | -------------------------------------------------------- | ----------------- |
| general | all `/api`                                               | 100 / 15 min / IP |
| auth    | register, login, refresh, reset-password                 | 50 / 15 min / IP  |
| otp     | verify-email, resend, forgot-password, verify-reset-code | 15 / 15 min / IP  |

- **Errors**: unexpected errors return a generic 500; no stack traces or SQL reach the client.

---

## Caching

Cache-aside on Redis (`src/utils/cache.util.js`). The API runs normally without Redis.

| Key                   | TTL   | Invalidated by                                  |
| --------------------- | ----- | ----------------------------------------------- |
| `trip:<id>`           | 300 s | create, accept, status change, settle, complete |
| `trips:discover:open` | 60 s  | same as above                                   |

Only the unfiltered discover list is cached; per-user filtering is applied after the read. Balances, settlements and payments are **never** cached.

---

## Avatars (S3 + CDN)

1. `POST /profiles/me/avatar/upload-url` → the API returns an `uploadUrl` and `objectKey` (`avatars/<userId>/<uuid>.<ext>`).
2. The client `PUT`s the image to `uploadUrl`. This is a presigned S3 URL, or, when `PUBLIC_API_BASE_URL` is set, an HMAC-signed API endpoint that writes to S3.
3. `POST /profiles/me/avatar/confirm` → the API checks the object with `HeadObject` and stores `avatar_key`.
4. Responses expose `avatarUrl = CDN_BASE_URL + "/" + avatar_key`.

Expense receipts use the same storage path with keys `receipts/<tripId>/<userId>/<uuid>.<ext>`. The picture is optional: create the expense without `receiptObjectKey` when the user skips the upload.

Moving to AWS: set real S3 credentials and region, point `CDN_BASE_URL` at CloudFront, and clear `PUBLIC_API_BASE_URL`. See `ek-shathe-ai-context/docs/superpowers/specs/2026-12-17-s3-cdn-learning-notes.md`.

---

## Database migrations

The schema is managed **only** through migrations in `src/migrations/`. The app never calls `sequelize.sync()`.

```bash
npm run migrate:generate -- add-something
npm run migrate
npm run migrate:status
npm run migrate:undo
```

When adding a required column to a populated table: add it as nullable, backfill, deploy, then add `NOT NULL` in a later migration.

---

## API documentation and Postman

- **Swagger UI**: `GET /api-docs`, generated from `src/docs/openapi.yaml`. Update the YAML with every endpoint change.
- **Postman**: import `postman/Ek-Shathe-API.postman_collection.json` and `postman/Ek-Shathe.local.postman_environment.json`. Login saves the access token for later requests.

Suggested end-to-end run: register organizer + 2 members → verify each (codes in Mailpit) → organizer creates trip → one member requests to join and the organizer accepts; the organizer invites the other (search `invitable-users`, then `POST /invitations`) and they accept → start → add shared expenses → balances → generate settlement → payers mark paid → receivers confirm → complete.

---

## Troubleshooting

| Symptom                                         | Fix                                                                                                                                                                  |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Missing required environment variable` on boot | Copy `.env.example` to `.env` and fill the required values                                                                                                           |
| Can't connect to Postgres from the host         | Use `localhost:5433` (Compose publishes 5433 → 5432)                                                                                                                 |
| No OTP email                                    | Start the worker; open Mailpit at http://localhost:8025                                                                                                              |
| No notifications appear                         | The worker isn't running, or Redis is down                                                                                                                           |
| A code change has no effect in Docker           | The `api` and `worker` images bake in the source (no bind mount). Rebuild: `docker compose up -d --build api worker`. A plain restart or `up -d` keeps the old image |
| Avatar upload fails on a phone                  | Set `PUBLIC_API_BASE_URL` and `CDN_BASE_URL=<ngrok>/media`                                                                                                           |
| `429 Too Many Requests` while testing           | Wait for the 15-minute window or restart the API (in-memory limiter)                                                                                                 |
| `409 Trip ledger is locked after settlement`    | Expected: expenses are frozen once settlement is generated                                                                                                           |

---

## Known limitations / roadmap

- No automated test suite yet (`npm test` is a placeholder); Postman is the current verification tool.
- Logging is `console`-based; structured logging (Winston/Morgan) and error tracking (Sentry) are planned.
- `/health` is liveness only: no `/ready` probe and no graceful shutdown handler yet.
- The Docker image runs as root; switch to the `node` user for production.
- Discover and My Trips return full lists (no pagination), and member counts are queried per trip.
- The rate-limit store is in-memory (per process); use a Redis store when running several instances.
- Notification enqueue happens after commit without an outbox, so an event can be lost if Redis is down at that moment.

---

Part of the Ek-Shathe workspace: `ek-shathe-ai-context` (specs, plans, learning notes), `ek-shathe-backend` (this repo), `ek_shathe_mobile` (Flutter client).
