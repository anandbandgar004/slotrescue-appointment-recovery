# SlotRescue – Development Roadmap

Development follows a strict 10-stage gated workflow (Stages 0–9) with mandatory **Code0** inspection checkpoints between stages.

| Stage | Title | Key Deliverables | Gate / Verification |
| :--- | :--- | :--- | :--- |
| **Stage 0** | Project Planning & Specifications | `PROJECT_SPEC.md`, `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `API_SPECIFICATION.md`, `DEVELOPMENT_ROADMAP.md`, `TESTING_STRATEGY.md` | User review & approval |
| **Stage 1** | Environment & Project Initialization | `client/` (React+Vite+Tailwind), `server/` (Express+Mongoose), health-check API, CORS, error handler, `.gitignore`, `.env.example`, initial Git commit | Server + DB + Client boot verified + Code0 checkpoint |
| **Stage 2** | Database Models & Authentication | All Mongoose models with indexes, `bcrypt`, JWT, `register`/`login`/`me` APIs, `protect` & `authorize` middleware | Valid/invalid auth tests + Code0 checkpoint |
| **Stage 3** | Clinic Services & Appointment Management | Service CRUD, batch slot generation, availability listing, transactional booking, patient history, cancellation | Booking/conflict/authz tests + Code0 checkpoint |
| **Stage 4** | Waiting-List Management | Join waitlist with date/time preferences, duplicate-entry guard, deterministic priority, cancel waitlist, admin monitoring | Waitlist CRUD & duplicate prevention tests + Code0 checkpoint |
| **Stage 5** | Core SlotRescue Recovery Engine | Transactional `recoveryService`, offer creation, `accept`/`decline` APIs, `node-cron` expiration + cascade, conflict exclusion | Concurrency, expiry, cascade & race-condition tests + Code0 checkpoint |
| **Stage 6** | Frontend Design & Implementation | Clean Healthcare SaaS UI: Public, Patient (dashboard, booking, waitlist, offers w/ countdown, notifications, profile), Admin (dashboard, services, slots, appointments, waitlist, recovery monitor, analytics, logs) | Full E2E UI-to-API verification + Code0 checkpoint |
| **Stage 7** | Analytics & Notifications | Real MongoDB aggregation analytics (`recoveryRate`, counts, breakdowns) + persistent in-app notifications | Aggregation accuracy & notification tests + Code0 checkpoint |
| **Stage 8** | Comprehensive Testing & Debugging | Full Vitest/Jest + Supertest suite covering unit, integration, concurrency, and full recovery workflows; `TESTING.md`, `API_DOCUMENTATION.md`, `CODE0_USAGE.md` | All tests passing + Code0 repo-wide security/quality review |
| **Stage 9** | Final Polish & Deployment | Production builds, seed demo data & demo accounts, deploy frontend + backend + Atlas, verify live scheduler, screenshots, demo video, final `README.md` | Live deployment verified + Final Code0 review |
