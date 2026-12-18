# CoreCraft Event Ticketing

A full-stack event-ticketing MVP built with TypeScript, Express, MongoDB/Mongoose, and React.

## Features
- Customer and organizer JWT roles
- Public browsing of published events
- Organizer event creation/editing with VIP and Regular inventory, promo-code management, refunds, and revenue reports
- Atomic reservations with 10-minute unpaid expiration
- VIP/Regular tickets and usage-limited promo codes
- Customer booking, simulated payment, booking history, and refund requests
- Simulated payment and organizer-approved refunds
- Organizer ticket-sales and net-revenue report (10% platform fee)
- Swagger docs at `/api/docs`

## Prerequisites
- Node.js 20 or newer
- npm
- MongoDB running as a replica set

MongoDB transactions require replica-set support. Use a local MongoDB replica set or a MongoDB
Atlas cluster.

## Local setup

1. Install dependencies:

```bash
npm install
```

2. Create backend environment variables:

```bash
cp .env.example .env
```

Set `MONGODB_URI`, `JWT_SECRET`, and `CRON_SECRET` to real local or Atlas values.
The remaining values in `.env.example` are suitable for local development.

3. Optionally configure the frontend:

```bash
cp frontend/.env.example frontend/.env.local
```

For normal local development, `frontend/.env.local` can contain `VITE_API_URL=http://localhost:4000/api`.
Vite falls back to `/api` when the variable is omitted.

4. Start MongoDB and the application:

```bash
npm run dev
```

- Frontend: `http://localhost:5173`
- API: `http://localhost:4000/api`
- Swagger: `http://localhost:4000/api/docs`

The in-process reservation worker checks for expirations once per minute while the backend is running.

### Environment variables

The root `.env.example` contains the backend variables:

```dotenv
NODE_ENV=development
PORT=4000
MONGODB_URI=mongodb+srv://<db_username>:<db_password>@<cluster>/<database>?retryWrites=true&w=majority
JWT_SECRET=<generate-a-long-random-secret>
CRON_SECRET=<generate-a-random-secret>
TEST_MONGODB_URI=mongodb://127.0.0.1:27018/<test_database_name>?replicaSet=rs0
BOOKING_EXPIRY_MINUTES=10
PLATFORM_FEE_PERCENTAGE=10
CLIENT_URL=http://localhost:5173
```

The frontend example is in `frontend/.env.example`:

```dotenv
VITE_API_URL=http://localhost:4000/api
```

Never commit `.env`, `.env.local`, database credentials, or generated secrets.

### Seed demo data

```bash
npm run seed
```

Seeding resets users, events, bookings, refunds, and promos. It is destructive and should only
be used with a disposable database.

- Organizer: `organizer@corecraft.test`
- Customers: `customer1@corecraft.test`, `customer2@corecraft.test`
- Password for all demo accounts: `Password123!`

## Tests

Set `TEST_MONGODB_URI` to a dedicated disposable MongoDB replica-set database. Test setup clears
its collections.

```bash
npm test
npm run test:concurrency
```

Concurrency tests send 50 HTTP booking requests per scenario. The verified results are 33
successful three-ticket bookings (99/100 seats reserved) and exactly 20 successful one-ticket
bookings (20/20 seats reserved); neither scenario overbooks.

## Production build

```bash
npm run build --workspace backend
npm run build --workspace frontend
npm start --workspace backend
```

## Vercel deployment

Deploy `backend/` and `frontend/` to their existing Vercel projects. Set `MONGODB_URI`,
`JWT_SECRET`, and `CRON_SECRET` in the backend project's Production environment, and set
`VITE_API_URL` in the frontend project to the backend URL ending in `/api`. The backend cron
expires reservations once per minute; this schedule requires a Vercel plan that supports
per-minute cron jobs.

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
- Admin accounts and admin routes are intentionally unsupported. Registration accepts only
  customer and organizer roles; the frontend explains that admin access is unavailable, and
  backend authorization rejects unsupported roles.

## Decisions

### Assumptions
- MongoDB is available with replica-set transactions enabled, including test databases.
- The application is an MVP; payments are simulation-only and should not be treated as a real
  payment integration.
- Demo organizer and customer accounts are for development and evaluation only.
- The reservation expiry window and platform fee are configurable but default to 10 minutes and
  10%, respectively.

### Key decisions and why
- **MongoDB transactions:** used for inventory and booking operations so concurrent requests can
  reserve or purchase tickets without overselling.
- **JWT bearer authentication:** kept the API stateless and supports separate customer and
  organizer authorization.
- **Separate workspaces:** Express and Vite remain independently runnable while npm workspaces
  provide one command for installing dependencies and starting both locally.
- **Environment-based configuration:** local defaults improve developer setup, while production
  startup validates required secrets and database settings.
- **In-process expiry worker plus Vercel cron:** the worker provides expiry during local/backend
  runtime, and the cron endpoint provides scheduled cleanup in deployment.
- **No real payment provider:** simulated payment and refund flows keep the MVP focused on
  inventory, authorization, and business rules rather than external-provider setup.
- **No admin role:** administrative access is outside this MVP; role checks are limited to
  customers and organizers, and admin registration is rejected.

### What remains
- Add a real payment provider and persistent payment/reconciliation records.
- Add automated end-to-end browser tests and CI/CD checks.
- Replace demo secrets and local fallbacks for production.
- Add monitoring, structured audit logs, and stronger operational alerting.
- Consider an external job queue or scheduler if expiry processing needs to scale beyond one
  backend process.
