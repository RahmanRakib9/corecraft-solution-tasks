# CoreCraft Event Ticketing

A small event-ticketing MVP with a TypeScript/Express API, MongoDB, and a React frontend.

## Features
- Customer and organizer JWT roles
- Public event browsing; organizer event and promo management
- Atomic reservations with 10-minute unpaid expiration
- VIP/Regular tickets and usage-limited promo codes
- Simulated payment and organizer-approved refunds
- Organizer ticket-sales and net-revenue report (10% platform fee)
- Swagger docs at `/api/docs`

## Setup
Requires Node.js 20+, npm, and a MongoDB replica set (transactions are used).

```bash
npm install
cp .env.example .env
npm run dev
```

The API runs at `http://localhost:4000/api`; the frontend at `http://localhost:5173`.
Set `MONGODB_URI`, `JWT_SECRET`, and `CRON_SECRET` in `.env`. The reservation worker checks for expiry every
30 seconds while the backend is running.

## Vercel deployment

Deploy `backend/` and `frontend/` to their existing Vercel projects. Set `MONGODB_URI`,
`JWT_SECRET`, and `CRON_SECRET` in the backend project's Production environment, and set
`VITE_API_URL` in the frontend project to the backend URL ending in `/api`. The backend cron
expires reservations once per minute; this schedule requires a Vercel plan that supports
per-minute cron jobs.

Seed demo data with `npm run seed`; this resets users, events, bookings, refunds, and promos, so
use a disposable database.

Demo password: `Password123!`
- Organizer: `organizer@corecraft.test`
- Customers: `customer1@corecraft.test`, `customer2@corecraft.test`

## Tests

Set `TEST_MONGODB_URI` to a dedicated disposable MongoDB replica-set database before running
tests. Test setup clears its collections.

```bash
npm test
npm run test:concurrency
```

Concurrency tests send 50 HTTP booking requests per scenario. The verified results are 33
successful three-ticket bookings (99/100 seats reserved) and exactly 20 successful one-ticket
bookings (20/20 seats reserved); neither scenario overbooks.

## API
- Auth: `POST /auth/register`, `POST /auth/login`, `GET /auth/me`
- Events: `GET /events`, `GET /events/:id`, `POST /events`, `PATCH /events/:id`
- Bookings: `POST /bookings`, `GET /bookings/my`, `GET /bookings/:id`, `POST /bookings/:id/pay`
- Promos: `POST/GET /events/:eventId/promos`, `PATCH /promos/:id`
- Refunds: `POST /bookings/:id/refunds`, `GET /refunds/my`, `GET /organizer/refunds`, `PATCH /refunds/:id/process`
- Organizer: `GET /organizer/events`, `GET /organizer/reports/:eventId`

## Business rules
- Reservations expire after 10 minutes; expiry releases ticket inventory and promo usage.
- Refunds must be requested at least 24 hours before the event. Organizers approve/reject requests;
  processing an approved refund returns inventory. Refunded promo usage is not restored.
- The 10% fee is based on the discounted payment. Refunded bookings are excluded from active sales
  and net earnings; simulated refunds reverse the customer payment and organizer share.
- Payments are simulated; no payment provider or admin portal is included.
