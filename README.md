# CoreCraft Event Ticketing MVP

A modular Node.js/TypeScript event-ticketing application with MongoDB transactions, an authenticated React UI, and simulated payments/refunds.

## Features
- JWT authentication and CUSTOMER, ORGANIZER, and ADMIN roles
- Published event discovery and event ownership controls
- Atomic ticket reservation with MongoDB replica-set transactions
- 10-minute unpaid reservation expiration worker
- Percentage/fixed promo codes with usage limits
- Simulated payment
- Customer refund requests with a 24-hour cutoff
- Organizer refund approval, rejection, and exactly-once processing
- Organizer sales/revenue dashboard with event selection and BDT formatting
- Backend-only admin authorization and reporting endpoints
- Organizer and platform revenue reports
- Swagger API documentation

The frontend intentionally does not include an Admin Dashboard.

## Stack
Node.js, Express, TypeScript, MongoDB, Mongoose, Zod, JWT, bcrypt, Vitest, Supertest, React, Vite, and Tailwind.

## Prerequisites
- Node.js 20+
- npm
- A running MongoDB instance

## Install
```bash
npm install
cp .env.example .env
```

## Deploy frontend and backend separately to Vercel

The Vercel CLI does not need to be installed globally; run it with `npx`. Create two Vercel projects from this repository and set their root directories separately:

1. **Backend:** set the project root to `backend`. `MONGODB_URI` and `JWT_SECRET` are required for database-backed API functionality. `CLIENT_URL` is optional; when omitted, the API allows cross-origin requests. Set `CRON_SECRET` only when configuring a scheduled request to the reservation cleanup endpoint. `BOOKING_EXPIRY_MINUTES` and `PLATFORM_FEE_PERCENTAGE` are optional.
2. Deploy the backend and note its production URL.
3. **Frontend:** set the project root to `frontend` and add `VITE_API_URL` as `https://<backend-production-domain>/api` before deploying.

Alternatively, deploy each project from the repository root with `npx vercel --cwd backend` and `npx vercel --cwd frontend`. Use `--prod` for production deployments. `.vercelignore` excludes local `.env*` files from uploads; add production secrets through Vercel's project environment-variable settings. The backend root and `/api/health` are liveness checks and report whether production configuration is complete. Without `MONGODB_URI` or `JWT_SECRET`, database-backed routes return `503 CONFIGURATION_MISSING`.

Vercel functions do not keep the local reservation-expiration interval running. Configure a scheduled GET request to `/api/cron/expire-reservations` (with `Authorization: Bearer <CRON_SECRET>`) on a plan/scheduler that supports the desired frequency. The endpoint expires pending reservations and releases their inventory.

## MongoDB
Start MongoDB separately, then configure `MONGODB_URI` in `.env`.

For a replica set, use a MongoDB replica-set connection string because booking/payment/refund operations use transactions.
For non-replicated local MongoDB, the application can start, but transaction-based operations require an available replica set.

## Run client and server with one command
```bash
npm run dev
```
Backend: `http://localhost:4000/api`; frontend: `http://localhost:5173`; Swagger: `http://localhost:4000/api/docs`.

Seed demo data after MongoDB is running:
```bash
npm run seed
```

## Demo accounts
All passwords: `Password123!`

- Admin: `admin@corecraft.test`
- Organizer: `organizer@corecraft.test`
- Customers: `customer1@corecraft.test`, `customer2@corecraft.test`

## Tests
```bash
npm test
npm run test:concurrency
```
Concurrency tests require a reachable MongoDB replica set and send 50 real HTTP requests to the Express app for each inventory scenario.

Verified integration coverage includes refund approval and processing, duplicate refund processing,
refund inventory restoration, promo usage restoration after unpaid expiration, and a BDT 900 payment
with a BDT 90 fee and BDT 810 organizer earnings.

Verified concurrency results against the configured MongoDB Atlas replica set:

- 100 initial tickets, 50 requests for 3 tickets: 33 successful, 17 rejected, 99 reserved, 1 remaining.
- 20 initial tickets, 50 requests for 1 ticket: 20 successful, 30 rejected, 20 reserved, 0 remaining.

No negative inventory or overbooking occurred.

## API overview
- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- `GET /api/events`, `GET /api/events/:id`, `POST /api/events`, `PATCH /api/events/:id`
- `GET /api/organizer/events`
- `POST /api/bookings`, `GET /api/bookings/my`, `GET /api/bookings/:id`, `POST /api/bookings/:id/pay`
- `POST /api/events/:eventId/promos`, `GET /api/events/:eventId/promos`, `PATCH /api/promos/:id`
- `POST /api/bookings/:id/refunds`, `GET /api/refunds/my`, `GET /api/organizer/refunds`, `PATCH /api/refunds/:id/process`
- `GET /api/organizer/reports/:eventId`, `GET /api/admin/reports`
- Admin: `GET/PATCH /api/admin/users`, `GET /api/admin/events`, `GET /api/admin/bookings`
- `GET /api/health`

## Business decisions
- **MongoDB:** document-oriented fit for nested event/ticket data, replica-set transactions, and operational simplicity.
- **Concurrency:** reservation uses one conditional `Event.updateOne` inside a transaction and verifies total capacity plus ticket quantity. A read cannot prove inventory remains available.
- **Transactions:** inventory, promo usage, and booking creation commit together or roll back together.
- **Expiration:** PENDING bookings expire 10 minutes after reservation. A worker checks every 30 seconds and lazy payment/details checks also expire eligible bookings.
- **Promo usage:** usage is incremented atomically during reservation and decremented for unpaid expiration/cancellation; refunded paid bookings do not restore it.
- **Refund cutoff:** requests are allowed only more than 24 hours before event start. Refund inventory restoration occurs only after simulated processing and only before the event starts.
- **Refund statuses:** requests are PENDING, organizers approve to APPROVED or reject to REJECTED, and approved refunds become PROCESSED exactly once. Rejected requests restore the booking to CONFIRMED.
- **Refund transaction:** request, approval/rejection, and processing use MongoDB transactions and conditional document transitions. Processing restores event and ticket-type inventory only before event start and never restores promo usage.
- **Fee:** 10% is calculated from discounted `totalAmount`; organizer net is collected payment minus the fee. A BDT 900 payment produces a BDT 90 fee and BDT 810 organizer earnings. A full refund reverses BDT 900 customer payment, BDT 90 fee, and BDT 810 organizer earnings; refunded bookings are excluded from active sales.
- **MVP trade-offs:** payment is simulated, webhook/dispute flows are omitted, and refunds are automatically approved by the process endpoint.
- **Future improvements:** Redis or queue-based jobs, distributed expiration processing, Stripe integration, idempotency keys, richer admin controls, and end-to-end CI.
