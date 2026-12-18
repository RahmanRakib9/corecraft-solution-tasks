# CoreCraft Event Ticketing

A ticket-booking application for customers and event organizers. The backend uses Express,
MongoDB, and TypeScript. The frontend uses React and Vite.

## Setup

### Requirements

- Node.js 20 or newer
- npm
- MongoDB running as a replica set (transactions are required)

### Run locally

1. Install dependencies from the repository root:

   ```bash
   npm install
   ```

2. Create the backend environment file:

   ```bash
   cp .env.example .env
   ```

   Set `MONGODB_URI`, `JWT_SECRET`, and `CRON_SECRET`. Use a MongoDB replica-set URI.
   For tests, set `TEST_MONGODB_URI` to a separate, disposable replica-set database.

3. Optionally configure the frontend:

   ```bash
   cp frontend/.env.example frontend/.env.local
   ```

   Set `VITE_API_URL=http://localhost:4000/api`, or leave the variable unset to use Vite's
   `/api` proxy.

4. Start the frontend and backend:

   ```bash
   npm run dev
   ```

   - Frontend: <http://localhost:5173>
   - API: <http://localhost:4000/api>
   - API documentation: <http://localhost:4000/api/docs>

The backend reads its environment variables from `.env`. Available settings are:

| Variable | Purpose | Default |
| --- | --- | --- |
| `NODE_ENV` | Runtime environment | `development` |
| `PORT` | Backend port | `4000` |
| `MONGODB_URI` | MongoDB connection string | Local `corecraft` database in development |
| `JWT_SECRET` | Signs authentication tokens | Development-only secret |
| `CRON_SECRET` | Protects reservation-expiration endpoint | None |
| `TEST_MONGODB_URI` | Disposable database for tests | None |
| `CONCURRENT_API_URL` | API URL for live concurrency test | Derived from `PORT` |
| `BOOKING_EXPIRY_MINUTES` | Time allowed to pay for a reservation | `10` |
| `PLATFORM_FEE_PERCENTAGE` | Organizer report platform fee | `10` |
| `CLIENT_URL` | Allowed frontend origin | `http://localhost:5173` |

Never commit `.env`, `.env.local`, database credentials, or real secrets.

### Seed demo data

```bash
npm run seed
```

Seeding clears and recreates demo users, events, bookings, refunds, and promo codes. Only use
it with a disposable database.

- Organizer: `organizer@corecraft.test`
- Customers: `customer1@corecraft.test`, `customer2@corecraft.test`
- Password for all demo accounts: `Password123!`

### Tests and builds

```bash
npm test
npm run build --workspace backend
npm run build --workspace frontend
```

Tests clear data in `TEST_MONGODB_URI`; point it at a disposable replica-set database. Never
point tests or seed commands at production data. The live concurrency test is run separately
with `npm run test:concurrent` and also requires a dedicated test database and a running backend.

## Promo code policy

- Organizers create and update promo codes for their own events.
- A promo code belongs to one event and is matched without regard to letter case.
- Each booking can use one promo code. Discounts can be a percentage or a fixed amount.
- The code must be active, unexpired, and below its maximum usage when the customer books.
- The discount cannot reduce the ticket subtotal below zero.
- A reservation does not consume a use. Usage is counted when payment succeeds, and the limit
  is checked again during payment.
- Unpaid, expired, or failed reservations do not consume promo usage.
- Promo usage is not restored when a booking is refunded.

## API endpoints

All API endpoints use the `/api` prefix; `GET /` is a root-level health check.
`JWT required` means send `Authorization: Bearer <token>`. Role and ownership checks are
enforced by the API.

| Method | Endpoint | Access |
| --- | --- | --- |
| `GET` | `/` | Public health check |
| `GET` | `/api/health` | Public health check |
| `GET` | `/api/docs` | Public Swagger documentation |
| `GET` | `/api/cron/expire-reservations` | `CRON_SECRET` bearer token |
| `POST` | `/api/auth/register` | Public |
| `POST` | `/api/auth/login` | Public |
| `GET` | `/api/auth/me` | JWT required |
| `GET` | `/api/events` | Public |
| `GET` | `/api/events/:id` | Public |
| `POST` | `/api/events` | Organizer |
| `PATCH` | `/api/events/:id` | Organizer; event owner |
| `GET` | `/api/organizer/events` | Organizer |
| `POST` | `/api/bookings` | Customer |
| `GET` | `/api/bookings/my` | Customer |
| `GET` | `/api/bookings/:id` | Customer; booking owner |
| `POST` | `/api/bookings/:id/pay` | Customer; booking owner |
| `POST` | `/api/events/:eventId/promos` | Organizer; event owner |
| `GET` | `/api/events/:eventId/promos` | Organizer; event owner |
| `PATCH` | `/api/promos/:id` | Organizer; event owner |
| `POST` | `/api/bookings/:id/refunds` | Customer; booking owner |
| `GET` | `/api/refunds/my` | Customer |
| `GET` | `/api/organizer/refunds` | Organizer |
| `PATCH` | `/api/refunds/:id/process` | Organizer; event owner |
| `GET` | `/api/organizer/reports/:eventId` | Organizer; event owner |

Admin routes are not supported. Requests under `/api/admin` are rejected.

## Business rules

- A pending reservation holds tickets for 10 minutes by default. Expiration releases the tickets.
- Payments and refunds are simulated; no payment provider is connected.
- Refund requests must be made at least 24 hours before the event. Organizers approve or reject
  refund requests. Processing an approved refund returns ticket inventory.
- The organizer report applies a 10% platform fee to discounted sales. Refunded bookings are
  excluded from active sales and net earnings.
- Promo usage is not restored after a refund.
- Booking, inventory, payment, and promo-usage updates use database transactions and conditional
  updates to prevent conflicting changes.

## Decisions

### Assumptions

- MongoDB is available with replica-set support for transactions.
- This is an MVP, so payment and refund actions are simulations rather than real financial
  transactions.
- The application supports customer and organizer roles. Admin tools are outside the current
  scope.
- A successful simulated payment represents a completed purchase for promo-usage tracking.
- A customer-requested refund does not automatically restore consumed promo usage.

### Key decisions and why

- **MongoDB transactions and conditional updates:** keep booking, inventory, payment, and promo
  updates consistent when concurrent requests compete for tickets or promo uses.
- **JWT and role-based authorization:** keep authentication stateless while restricting actions
  by role and resource ownership.
- **Zod request validation:** reject invalid request data before it reaches business logic.
- **Short-lived reservations:** give customers time to complete checkout, then release unpaid
  tickets automatically.
- **Cron-based expiration:** keep the MVP simple with an in-process schedule and a protected
  endpoint for deployment cron jobs.
- **Per-event promo codes:** let organizers manage discounts for their own events and count
  successful redemptions.
- **Guarded state transitions:** prevent repeated payment, expiration, or refund processing from
  applying the same inventory or booking change twice.
- **Centralized error handling:** return consistent validation and application errors without
  exposing unexpected internal errors to API clients.

### What I would improve with more time

- **Reliable background jobs:** move reservation expiration to BullMQ and Redis for persistent
  delayed jobs, automatic retries, and job monitoring. Keep expiration safe to retry.
- **Real payments:** integrate a payment provider and tokenized payment methods. Add safe
  payment retries, idempotency keys, verified webhooks, and reconciliation for delayed or
  duplicate payment notifications.
- **Booking and refund coverage:** expand automated tests for concurrent bookings, the last
  available promo use, payment racing with reservation expiry, and refund processing.
- **Production readiness:** add rate limiting, structured logs, error tracking, operational
  metrics, security auditing, and CI/CD checks.
- **Customer experience:** add booking and refund notifications, richer organizer reporting,
  and complete promo-code management in the UI.

## Known limitations

- Payment and refund processing are simulated.
- Admin functionality and customer notifications are not implemented.
- Reservation expiration uses a periodic in-process job; it is not a distributed queue.
- Production payment reconciliation, monitoring, and deployment operations need further work.
