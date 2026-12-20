# SlotRescue – Intelligent Appointment Cancellation Recovery Platform

SlotRescue is a full-stack MERN (MongoDB, Express.js, React.js, Node.js) platform built to automatically recover clinic appointment capacity lost to short-notice cancellations.

When a patient cancels a confirmed appointment, SlotRescue's recovery engine atomically releases the slot, matches eligible waiting-list patients by service, preferred dates, and full-fit time windows (excluding conflicting bookings and prior decliners), and dispatches a time-limited, server-enforced recovery offer. Accepting refills the slot atomically; declining or expiration automatically cascades to the next candidate.

---

## Key Features

### Patient Portal (`PATIENT`)
- Secure registration, JWT authentication, and profile management
- Browse active clinic services and real-time `AVAILABLE` appointment slots
- Transactional appointment booking (zero double-booking) and cancellation
- Join waiting list with multiple preferred dates and daily time windows (`HH:mm` full-fit)
- Receive time-limited recovery offers with a server-synced countdown timer (`MM:SS`)
- Accept or decline offers and view persistent in-app notifications

### Administrator Portal (`ADMIN`)
- Real-time KPI dashboard and MongoDB-aggregated recovery analytics
- Create, edit, and activate/deactivate clinic services
- Batch-generate appointment slots with clinic-timezone conversion (`CLINIC_TIMEZONE`)
- Monitor all appointments, waiting-list queue (deterministic FIFO priority), and recovery offers
- Immutable `ActivityLog` audit trail

### Core Recovery Engine Guarantees
- **ACID Transactions & Atomic Updates:** Booking, cancellation, offer creation, acceptance, decline, and expiration run inside MongoDB transactions.
- **Database-Level Uniqueness:** Partial unique indexes enforce at most one `CONFIRMED` appointment per slot and at most one `PENDING` recovery offer per slot.
- **Dual Expiration Enforcement:** `node-cron` sweeps expired offers every 30 seconds and cascades to the next candidate, while `POST /offers/:id/accept` validates `expiresAt > now` server-side (`410 Gone`).
- **Recovery Rate Formula:**
  $$\text{Recovery Rate (\%)} = \frac{\text{Recovered Appointments}}{\text{Cancelled Appointments with } \texttt{recoveryAttempted = true}} \times 100$$

---

## Tech Stack

- **Frontend:** React 18, Vite 6, Tailwind CSS v4, React Router v7, Axios, Lucide Icons
- **Backend:** Node.js, Express.js, Mongoose 8, JWT, bcrypt, Zod, `node-cron`, Helmet, `express-rate-limit`
- **Database:** MongoDB Atlas (replica set required for multi-document ACID transactions)
- **Testing:** Vitest, Supertest, `mongodb-memory-server` (`MongoMemoryReplSet`)

---

## Project Structure

```text
slotrescue-appointment-recovery/
├── client/                 # React + Vite + Tailwind SPA (vercel.json included)
├── server/                 # Express REST API + Mongoose models + recovery engine + tests
│   ├── config/             # env.js, db.js, cors.js
│   ├── controllers/        # Thin HTTP controllers
│   ├── jobs/               # lifecycleJob.js (node-cron 30s sweep)
│   ├── middleware/         # protect, authorize, validate, errorHandler
│   ├── models/             # 8 Mongoose schemas + partial unique indexes
│   ├── routes/             # /api/v1/* Express routers
│   ├── scripts/            # seedDemo.js (fictional demo data & accounts)
│   ├── services/           # Business logic & transactional recovery engine
│   ├── tests/              # 6 Vitest + Supertest suites (30 tests)
│   ├── utils/              # AppError, asyncHandler, timeUtils, matchingUtils
│   └── validators/         # Zod request schemas
├── docs/                   # Architecture, Schema, API, Testing, Roadmap, Code0 log
├── PROJECT_SPEC.md
└── .env.example
```

---

## Local Setup

### 1. Prerequisites
- Node.js >= 20, npm >= 10
- MongoDB Atlas cluster (or local MongoDB replica set)

### 2. Install Dependencies
```bash
npm run install:all
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env` at the project root (or `server/.env`):
```env
NODE_ENV=development
PORT=5000
MONGO_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/slotrescue?retryWrites=true&w=majority
CLIENT_URL=http://localhost:5173
JWT_SECRET=replace_with_a_strong_random_secret
JWT_EXPIRES_IN=7d
CLINIC_TIMEZONE=Asia/Kolkata
RECOVERY_OFFER_TTL_MINUTES=15
MIN_RECOVERY_LEAD_MINUTES=15
VITE_API_BASE_URL=/api/v1
```

### 4. Seed Realistic Demo Data (Optional)
```bash
npm run seed
```
Demo accounts created by `seedDemo.js`:
- **Admin:** `admin@slotrescue.demo` / `AdminPass123!`
- **Patient (with live pending offer):** `maya.patel@slotrescue.demo` / `PatientPass123!`
- **Patient:** `arjun.rao@slotrescue.demo` / `PatientPass123!`
- **Patient:** `sara.khan@slotrescue.demo` / `PatientPass123!`

### 5. Run in Development
```bash
# Terminal 1 (Backend on http://localhost:5000)
npm run dev:server

# Terminal 2 (Frontend on http://localhost:5173)
npm run dev:client
```

---

## Testing

All automated tests run against an in-memory MongoDB replica set (`MongoMemoryReplSet`) so ACID transactions, partial unique indexes, concurrency races, and aggregations are genuinely exercised:

```bash
npm run test:server
```
- **6 test files, 30 / 30 tests passing** (see [docs/TESTING.md](docs/TESTING.md)).

---

## Production Deployment Guide

1. **Database (MongoDB Atlas):** Create a cluster, allow network access, and copy the `MONGO_URI` connection string.
2. **Backend (Render / Railway / Fly.io):**
   - Root directory: `server`
   - Build command: `npm install`
   - Start command: `npm start`
   - Set env vars (`NODE_ENV=production`, `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL=<vercel-url>`, `CLINIC_TIMEZONE`, `RECOVERY_OFFER_TTL_MINUTES`, `MIN_RECOVERY_LEAD_MINUTES`).
   - `server.js` starts `lifecycleJob.js` automatically so offer expiration runs continuously in production (ensure the host keeps the web service always-on or hits `/api/v1/health` if on a sleeping free tier).
3. **Frontend (Vercel):**
   - Root directory: `client`
   - Build command: `npm run build` (`dist/`)
   - Set `VITE_API_BASE_URL=https://<your-backend-domain>/api/v1`
   - `client/vercel.json` handles SPA route rewrites.

---

## Documentation
- [Project Specification](PROJECT_SPEC.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Testing Documentation](docs/TESTING.md)
- [Code0 Usage & Evaluation Log](docs/CODE0_USAGE.md)

---

## Known Limitations
- Notifications are in-app (polling/refresh on navigation); email/SMS delivery is out of scope for this assessment.
- Background `node-cron` runs in-process inside the Node.js server; if horizontally scaled to multiple backend instances, a distributed lock (e.g., MongoDB lease) should guard `lifecycleJob`.
- MongoDB Atlas (or a replica set) is required because multi-document transactions are used for booking, cancellation, and recovery acceptance.
