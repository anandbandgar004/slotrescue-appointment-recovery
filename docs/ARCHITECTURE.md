# SlotRescue – System Architecture

## 1. High-Level Architecture

SlotRescue follows a decoupled 3-tier MERN architecture:
- **Client (`client/`):** React 18 + Vite SPA styled with Tailwind CSS, using React Router for role-based routing, React Context for authentication & notification state, and an Axios service layer with JWT interceptors.
- **Server (`server/`):** Node.js + Express REST API organized in a strict layered architecture (`Routes` -> `Validators` -> `Controllers` -> `Services` -> `Models`), with `node-cron` running an in-process recovery expiration scheduler.
- **Database (MongoDB Atlas):** Document store with Mongoose ODM, schema-level validations, compound/partial unique indexes, and multi-document ACID transactions.

```text
+-----------------------+         HTTPS / JSON (JWT)        +------------------------+
|   React + Vite SPA    |  <----------------------------->  |   Express.js REST API  |
|  (Tailwind, Context)  |                                   |  (Controllers/Services)|
+-----------------------+                                   +-----------+------------+
                                                                        |
                                                       +----------------+----------------+
                                                       |                                 |
                                                       v                                 v
                                          +------------------------+        +------------------------+
                                          |  MongoDB Atlas (ODM)   |        |  node-cron Scheduler   |
                                          |  (Transactions/Indexes)|        | (Offer Expiry Cascade) |
                                          +------------------------+        +------------------------+
```

---

## 2. Folder Structure

```text
slotrescue-appointment-recovery/
├── client/
│   ├── src/
│   │   ├── assets/             # Logos, icons, static media
│   │   ├── components/         # Reusable UI (Navbar, Sidebar, StatusBadge, CountdownTimer, Modal, etc.)
│   │   ├── context/            # AuthContext, NotificationContext
│   │   ├── hooks/              # useCountdown, usePolling, useAuth
│   │   ├── pages/
│   │   │   ├── public/         # LandingPage, LoginPage, RegisterPage
│   │   │   ├── patient/        # PatientDashboard, BookAppointment, MyAppointments, WaitlistPage, RecoveryOffersPage, NotificationsPage, ProfilePage
│   │   │   └── admin/          # AdminDashboard, ManageServices, ManageSlots, ManageAppointments, MonitorWaitlist, RecoveryMonitor, AnalyticsPage, ActivityLogsPage
│   │   ├── services/           # api.js (Axios instance) + domain API modules
│   │   ├── utils/              # Date/time formatters, status helpers
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
│
├── server/
│   ├── config/                 # db.js, env.js, cors.js
│   ├── models/                 # User, Service, AppointmentSlot, Appointment, WaitlistEntry, RecoveryOffer, Notification, ActivityLog
│   ├── controllers/            # Thin HTTP handlers (parse req, call service, send res)
│   ├── routes/                 # Express routers mounted under /api/v1/*
│   ├── services/               # Core business logic (authService, slotService, appointmentService, waitlistService, recoveryService, analyticsService, notificationService)
│   ├── jobs/                   # lifecycleJob.js (node-cron: offer expiry, slot/waitlist expiry, appt completion)
│   ├── middleware/             # authMiddleware, roleMiddleware, validateMiddleware, errorMiddleware
│   ├── validators/             # Zod schemas for request validation
│   ├── utils/                  # AppError, asyncHandler, timeUtils, logger
│   ├── tests/                  # Unit & integration tests (Vitest/Jest + Supertest)
│   ├── app.js                  # Express app configuration (testable without listening)
│   ├── server.js               # Entry point (DB connect, cron start, HTTP listen)
│   └── package.json
│
├── docs/                       # Specifications, schemas, API docs, testing, Code0 logs
│   ├── ARCHITECTURE.md
│   ├── API_SPECIFICATION.md
│   ├── DATABASE_SCHEMA.md
│   ├── DEVELOPMENT_ROADMAP.md
│   ├── TESTING_STRATEGY.md
│   └── CODE0_USAGE.md          # Planned deliverable (Stage 8)
│
├── PROJECT_SPEC.md
├── README.md
├── .env.example
└── .gitignore
```

---

## 3. Backend Layered Responsibilities

| Layer | Responsibility | Rules |
| :--- | :--- | :--- |
| **Routes** | Map HTTP method + path to middleware chain and controller. | No business logic or DB queries. |
| **Middleware** | JWT verification (`protect`), RBAC (`authorize('ADMIN')`), Zod validation (`validate(schema)`), global error handler. | Fail fast with structured `4xx` responses. |
| **Controllers** | Extract validated `req.body`/`req.params`/`req.query` and `req.user`, call service, format JSON response. | Keep thin; no direct Mongoose calls. |
| **Services** | Implement all business rules, MongoDB transactions, recovery engine logic, and side-effect logging/notifications. | Reusable by both controllers and cron jobs. |
| **Models** | Define Mongoose schemas, field constraints, enums, timestamps, and indexes. | Enforce structural integrity at DB level. |

---

## 4. Core Recovery Engine Flow & State Machine

### 4.1 Slot State Transitions
- `AVAILABLE` -> `BOOKED` (direct patient booking)
- `BOOKED` -> `RECOVERING` (patient cancels future appointment & recovery engine starts)
- `BOOKED` -> `AVAILABLE` (if recovery finds 0 eligible candidates immediately)
- `RECOVERING` -> `BOOKED` (patient accepts recovery offer; `isRecovered = true`)
- `RECOVERING` -> `AVAILABLE` (all eligible candidates declined/expired)
- `AVAILABLE` / `RECOVERING` -> `EXPIRED` (slot `startTime` passes without booking)

### 4.2 Concurrency & Transaction Boundaries
1. **Direct Booking (`bookSlot`):**
   - Runs inside a Mongoose `ClientSession` transaction.
   - Atomically updates `AppointmentSlot` where `{ _id: slotId, status: 'AVAILABLE', startTime: { $gt: now } }` -> `status: 'BOOKED'`.
   - Checks patient has no overlapping `CONFIRMED` appointment.
   - Inserts `Appointment` (`status: 'CONFIRMED'`). Partial unique index on `slotId` guarantees at most one `CONFIRMED` appointment per slot.
2. **Cancellation & Trigger (`cancelAppointment`):**
   - Runs inside a transaction.
   - Atomically updates `Appointment` (`status: 'CONFIRMED'` -> `'CANCELLED'`).
   - Transitions `AppointmentSlot` to `'RECOVERING'`.
   - Calls `recoveryService.offerNextCandidate(slotId, session)` to find the top eligible `WaitlistEntry`, mark it `'OFFERED'`, and insert a `RecoveryOffer` (`status: 'PENDING'`). If none found, sets slot back to `'AVAILABLE'`.
3. **Offer Acceptance (`acceptOffer`):**
   - Runs inside a transaction.
   - Atomically updates `RecoveryOffer` where `{ _id: offerId, patientId: userId, status: 'PENDING', expiresAt: { $gt: now } }` -> `status: 'ACCEPTED'`.
   - Atomically updates `AppointmentSlot` where `{ _id: slotId, status: 'RECOVERING' }` -> `status: 'BOOKED'`, `isRecovered: true`.
   - Creates `Appointment` (`status: 'CONFIRMED'`, `wasRecovered: true`, `recoveryOfferId: offerId`).
   - Updates `WaitlistEntry` -> `status: 'FULFILLED'`.
   - Logs `ActivityLog` and creates `Notification`.
4. **Lifecycle Scheduler (`node-cron` every 30s in `lifecycleJob.js`):**
   - **Offer Expiry & Cascade:** Queries `RecoveryOffer` where `{ status: 'PENDING', expiresAt: { $lte: now } }`. Processes each in its own transaction: `PENDING -> EXPIRED`, returns waitlist entry `OFFERED -> ACTIVE`, and invokes `offerNextCandidate(slotId, session)` (which re-checks `slot.startTime > now + MIN_RECOVERY_LEAD_MINUTES` before issuing a new offer).
   - **Slot Expiry:** Marks `AVAILABLE` or `RECOVERING` slots with `startTime <= now` as `EXPIRED` (cancelling any stranded `PENDING` offer).
   - **Appointment Completion:** Marks `CONFIRMED` appointments whose `slot.endTime <= now` as `COMPLETED`.
   - **Waitlist Expiry:** Marks `ACTIVE` waitlist entries whose `preferredDates` are all before today (in `CLINIC_TIMEZONE`) as `EXPIRED` (`resolvedAt: now`).

---

## 5. Frontend Architecture & Design Language

- **Visual Theme:** Clean healthcare SaaS UI:
  - Background: `#F8FAFC` (Slate 50) / `#FFFFFF` cards
  - Navigation: Deep Navy (`#0F172A` / `#1E293B`)
  - Primary Accent: Teal / Emerald (`#0D9488` / `#14B8A6`)
  - Semantic Status Badges: Confirmed (Emerald), Recovering/Pending (Amber), Cancelled/Expired (Rose), Available (Sky/Teal).
- **Pages:**
  - **Public:** Landing Page, Login, Register.
  - **Patient:** Dashboard (next appointment + active recovery offers banner), Book Appointment (service + date + slot grid), My Appointments (upcoming/past + cancel modal), Waiting List (join form + active entries), Recovery Offers (live countdown timer + Accept/Decline), Notifications, Profile.
  - **Admin:** Dashboard (KPI cards + quick recovery feed), Services, Slots (generator + table), Appointments, Waiting List, Recovery Monitor (active/expired/declined/recovered), Analytics (charts + recovery rate breakdown), Activity Log.
- **Auth Persistence:** JWT stored in `localStorage` (with `AuthContext` hydrating `/api/v1/auth/me` on app boot) and Axios response interceptor handling `401` logout.

---

## 6. Security Considerations

- **Password Security:** `bcrypt` hashing with salt rounds = 10; `passwordHash` excluded from queries by default (`select: false`).
- **Authentication & RBAC:** Short-lived JWT (`7d` or configurable), verified in `protect` middleware; `authorize(...roles)` enforces `PATIENT` vs `ADMIN`. Disabled accounts (`isActive === false`) are rejected with `403 Forbidden` on login and in `protect`.
- **Input Validation:** Every `POST`/`PATCH`/`PUT` endpoint validated with `zod` schemas, stripping unknown fields to prevent mass assignment.
- **Ownership Checks:** Patients can only cancel their own appointments, view/cancel their own waitlist entries, and accept/decline offers addressed to their `patientId`.
- **Headers & Rate Limiting:** `helmet`, strict `cors` origin, and `express-rate-limit` on auth endpoints.
