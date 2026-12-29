# Petzi Backend

NestJS backend for **Petzi** — a pet care mobile app with phone-based authentication and Google OAuth.

## Features

- **Registration flow**:
  1. Send OTP to mobile number
  2. Verify OTP → receive short-lived `registrationToken`
  3. Submit profile + password with the registration token
- **Login flow**: Mobile OTP verification
- **Google OAuth** login (one-time exchange code → access token)
- Soft-delete account with password, delete OTP, or fresh Google exchange code
- JWT-based session management
- Persian validation error messages
- Mock SMS in development (OTP logged to console)
- Rate-limited OTP endpoints with one-time, hashed verification codes
- Private, authenticated pet-document downloads
- Swagger / OpenAPI docs at `/api/docs`

## Prerequisites

- Node.js 20.19+ (or 22.12+); CLI/generators need 22.22.3+, 24.15+, or 26+
- PostgreSQL 14+
- Docker and Docker Compose (optional)

Tooling follows NestJS 12 defaults: ESM (`"type": "module"`), SWC builder, Vitest, and oxlint.

## Setup

```bash
# Install dependencies
npm install

# Copy environment file
cp .env.example .env

# Create PostgreSQL database
createdb petzi

# Start development server
npm run start:dev
```

API base URL: `http://localhost:3000/api/v1`

Swagger UI: `http://localhost:3000/api/docs`

## Docker

Copy `.env.example` to `.env`, then start Postgres and the API:

```bash
cp .env.example .env
docker compose up --build
```

Hot-reload development stack:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

The first start (and any later `package-lock.json` change) runs `npm ci` inside the container so Linux-native packages like `@swc/core` stay in sync. File watching uses polling so edits on the Windows/macOS host reload correctly.

If `start:dev` still complains about missing `@swc/*` after a dependency upgrade, reset the dev node_modules volume:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml down
docker volume rm petzi-backend_petzi_node_modules
```

Stop containers:

```bash
docker compose down
```

Postgres data and uploaded profile pictures are stored in named Docker volumes.

Postgres is **not** exposed on `localhost:5432` by default (avoids conflicts with a local PostgreSQL install or Windows port restrictions). The API connects to it over the Docker network. To access the DB from your machine, uncomment the `ports` section in `docker-compose.yml` and use host port `5433`.

## Swagger

After starting the server, open [http://localhost:3000/api/docs](http://localhost:3000/api/docs).

Use **Authorize** in Swagger UI and paste the `accessToken` from login or registration.

Authorization is persisted in the browser for that session.

## Environment Variables

See `.env.example` for all options. Key variables:

| Variable | Description |
|----------|-------------|
| `DB_*` | PostgreSQL connection |
| `DB_SYNCHRONIZE` | Auto-create tables (`true` only for local development) |
| `DEMO_DATA` | `true` lets the seeds and `demo:reset` run with `NODE_ENV=production` |
| `BACKUP_DIR` | Where backups are stored (default `./backups`) |
| `JWT_SECRET` | JWT signing secret |
| `CORS_ORIGINS` | Comma-separated allowed frontend origins |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret |
| `NODE_ENV` | `development` enables the mock SMS provider and the sandbox payment gateway |
| `APP_URL` | Public URL of this API as the browser reaches it (payment callbacks, sandbox page). Must use the same host port as `PORT` (default `http://localhost:3000`) |
| `PUBLIC_SITE_URL` | Frontend base for share links and the payment result redirect; falls back to the origin of `FRONTEND_REDIRECT_URL`, then the first `CORS_ORIGINS` entry |

## Demo data

There is no production version yet, so a database is something to throw away and
fill again. One command drops every table, runs the migration, seeds the demo
data and saves the result as the backup «داده نمونه»:

```bash
npm run demo:reset                                    # from source
docker compose exec api npm run demo:reset:dist       # running API container
docker compose run --rm api npm run demo:reset:dist   # container that cannot start
```

**It deletes all data in the configured database.** Backups are kept. With
`NODE_ENV=production` it and the seeds below refuse to run unless
`DEMO_DATA=true` is set.

After the first reset an Admin can return to the demo data from the panel:
Settings → Backup → restore «داده نمونه».

The seed can also run on its own, without deleting anything:


`src/seeds/dev-seed.ts` fills a development database with two clinics (with
gallery images), four vets, services, working hours, approved reviews, demo and
reviewer pets (with weight / vaccine / medication / event history for charts),
and reservations: a completed, unreviewed visit (to test reviews) and an
upcoming unpaid one (to test payment), two petshops and a shelter with reviews.
It is idempotent. `src/seeds/admin-auth-seed.ts` adds the Admin accounts the
frontend tests use.

```bash
npm run seed:dev                                          # from source
docker exec petzi-backend-api-1 node dist/seeds/dev-seed.js   # in the API container
npm run seed:fill-pets                                    # enrich every active pet in the DB
```

Log in as the demo owner with `09120000000`; the OTP is printed by the mock
SMS provider in the API logs (requires `NODE_ENV=development`).

## Database schema

`src/migrations/` starts with one migration, `InitialSchema`, that creates
everything. It replaced the 21 migrations written before the first release, so a
database made by those (or by `DB_SYNCHRONIZE`) cannot be upgraded: the
migration stops with a message, and `demo:reset` starts over. New changes get
their own migration as usual.

## Backups

Settings → Backup in the Admin panel writes real backups: the database, the
settings and the uploaded files, as a gzipped file next to a small
description, in `BACKUP_DIR` (default `./backups`, the `petzi_backups` volume in
Docker). Restoring replaces what the backup holds in one transaction, after
saving the current state as a safety backup. A backup can only be restored to
the schema it was made with; after a schema change, run `demo:reset` for a new
«داده نمونه». Automatic backups follow the schedule in the settings.

## Payments

Gateways implement `PaymentGatewayProvider`
(`src/modules/payments/gateways/gateway.types.ts`) and are picked by
`PaymentGatewayService` from the admin payment-gateway settings. Shipped:
`zarinpal`, plus development-only `sandbox` and `mock`, which production never
uses. To add a real gateway, implement the interface, register it in
`PaymentsModule` and the service's provider map, and enable it in settings.

`GET /api/v1/payments/gateways` lists what the payer can choose from (code and
name only): enabled in settings and implemented here. Both checkouts take the
chosen code as `gateway`; without it the first one is used.

With no real gateway enabled, development uses the sandbox: a payment page at
`GET /api/v1/payments/sandbox/:authority` with "pay" and "cancel" buttons
(sessions are in memory; 404 in production).

Reservation flow:

1. `POST /api/v1/reservations/:id/checkout` → `{ redirectUrl }`; send the payer there.
2. The gateway returns to `GET /api/v1/reservations/payments/callback`, which
   verifies the payment and redirects to the frontend
   `/services/payment?status=success|failed&reservationId=…`.
3. Reservation list and detail include `paymentStatus`
   (`unpaid|pending|paid|refunded`) and `canPay`.

## Admin reports and Reservation extras

Routes and parameters are in Swagger (`/api/docs`).

- A report is built from platform data while `POST /admin/reports` waits. The
  Excel file is stored in `admin_reports.file`, so only the admin-guarded
  download serves it. A build that throws is kept with status `failed`.
- One report holds at most 10,000 rows (`MAX_REPORT_ROWS`).
- Ranges are whole Tehran days. Reservations are picked by appointment time,
  revenue by payment date, reviews by submission time (approved only) and
  vaccines by injection date.
- `GET /admin/reports/stats` compares the last 30 days with the 30 before.
  `changePercent` is `null` when the earlier period is empty. For open tickets
  it compares tickets opened, because past open counts are not stored.
- The reschedule `reason` and `notes` appear in the staff timeline, not in the
  owner's Reservation history.

## API Endpoints

### Health
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/v1/health` | Health check |

### Registration
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/v1/auth/register/send-otp` | — | Send registration OTP |
| POST | `/api/v1/auth/register/verify-otp` | — | Verify OTP → `registrationToken` |
| POST | `/api/v1/auth/register` | — | Complete registration (token + profile + password) |

### Login
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/v1/auth/login/send-otp` | — | Send login OTP |
| POST | `/api/v1/auth/login/verify-otp` | — | Verify OTP, get access token |

### OAuth & Profile
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/v1/auth/google` | — | Redirect to Google login |
| GET | `/api/v1/auth/google/callback` | — | Google OAuth callback (`?code=` one-time) |
| POST | `/api/v1/auth/google/exchange` | — | Exchange Google one-time code for access token |
| GET | `/api/v1/auth/me` | Access token | Get current user profile |
| POST | `/api/v1/auth/me/delete/send-otp` | Access token | Send delete-account OTP |
| DELETE | `/api/v1/auth/me` | Access token | Soft-delete (password, OTP, or Google exchange) |

### Pets
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/v1/pets` | Access token | Create draft pet |
| GET | `/api/v1/pets` | Access token | List pets (`?status=draft\|active`) |
| GET | `/api/v1/pets/{id}` | Access token | Get pet (draft or active) |
| PATCH | `/api/v1/pets/{id}` | Access token | Partial update — send any fields |
| POST | `/api/v1/pets/{id}/vaccines` | Access token | Add vaccine |
| POST | `/api/v1/pets/{id}/documents` | Access token | Upload documents |
| GET | `/api/v1/pets/{id}/documents/{documentId}/download` | Access token | Download a private document |
| POST | `/api/v1/pets/{id}/submit` | Access token | Submit form → active |
| DELETE | `/api/v1/pets/{id}` | Access token | Delete draft |

## Example: Full Registration

```bash
# 1. Send OTP
curl -X POST http://localhost:3000/api/v1/auth/register/send-otp \
  -H "Content-Type: application/json" \
  -d '{"phoneNumber": "09123456789"}'

# 2. Verify OTP → registrationToken
curl -X POST http://localhost:3000/api/v1/auth/register/verify-otp \
  -H "Content-Type: application/json" \
  -d '{"phoneNumber": "09123456789", "code": "123456"}'

# 3. Complete registration with registrationToken
curl -X POST http://localhost:3000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "phoneNumber": "09123456789",
    "registrationToken": "<token from step 2>",
    "fullName": "علی محمدی",
    "email": "ali@example.com",
    "dateOfBirth": "1990-01-15",
    "password": "SecurePass1!"
  }'
```

## Project Structure

```
src/
├── common/           # Enums, validators
├── config/           # Environment configuration
├── modules/
│   ├── auth/         # Authentication (register, login, OAuth)
│   ├── users/        # User entity & service
│   ├── otp/          # OTP generation & verification
│   ├── sms/          # SMS delivery (mock in dev)
│   └── pets/         # Pet drafts, vaccines, and private documents
├── app.module.ts
└── main.ts
```

## Scripts

| Command | Description |
|---------|-------------|
| `npm run start:dev` | Start with hot reload |
| `npm run build` | Compile TypeScript |
| `npm run start:prod` | Run compiled app |
| `npm run test` | Run unit tests |
| `npm run demo:reset` | Delete everything and start again with demo data |
| `npm run seed:dev` | Seed development data without deleting |
| `npm run seed:fill-pets` | Fill all active pets with chart/care mock history |
