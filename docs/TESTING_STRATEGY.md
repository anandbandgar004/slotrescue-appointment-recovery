# SlotRescue – Testing Strategy

## 1. Testing Stack
- **Test Runner:** Vitest (or Jest) with ES Modules / Node environment
- **HTTP Integration:** Supertest against `server/app.js`
- **Database Isolation:** MongoDB Atlas test database or `mongodb-memory-server` configured as a **replica set** (`MongoMemoryReplSet`) so multi-document ACID transactions are genuinely exercised in automated tests.

---

## 2. Test Levels

### 2.1 Unit Tests
- Deterministic priority sorting & time-window matching helpers (`HH:mm` overlap, `YYYY-MM-DD` matching).
- Recovery rate calculation edge cases (`0` denominator, rounding).
- Zod request validation schemas (valid & malformed payloads).

### 2.2 Integration & API Tests
- **Auth & RBAC:** Registration, duplicate email rejection, login, invalid password, missing/expired JWT (`401`), patient accessing admin route (`403`).
- **Services & Slots:** Service creation/deactivation, slot generation, duplicate slot prevention.
- **Appointments:** Successful booking, booking already-booked slot (`409`), patient overlapping-time booking (`409`), invalid cancellation (`400`/`403`).
- **Waiting List:** Joining with preferences, rejecting duplicate overlapping active entry (`409`), cancelling entry.
- **Recovery Engine (Critical):**
  1. Cancel appointment -> slot becomes `RECOVERING` -> top-priority eligible waitlist patient receives `PENDING` offer.
  2. Patient with conflicting confirmed appointment is skipped.
  3. Patient accepts offer -> slot becomes `BOOKED` (`isRecovered: true`), appointment created (`wasRecovered: true`), waitlist entry `FULFILLED`.
  4. Patient declines offer -> waitlist returns to `ACTIVE`, next eligible candidate receives offer.
  5. Offer expires -> cron/expiry handler marks `EXPIRED` and cascades to next candidate; if none left, slot becomes `AVAILABLE`.
  6. Accepting an already-expired offer (before cron runs) fails with `410 Gone`.
- **Analytics & Notifications (Stage 7):**
  - Recovery rate calculation accuracy (`recoveryAttempted = true` denominator, `0%` when denominator is `0`).
  - Notification creation on booking, cancellation, recovery offer, acceptance, and expiration, plus `unreadCount` and mark-read endpoints.

### 2.3 Concurrency & Race-Condition Tests
- **Simultaneous Booking:** Fire `Promise.all([bookSlot(A), bookSlot(B)])` on the same `AVAILABLE` slot -> exactly 1 succeeds (`201`), 1 fails (`409`).
- **Repeated / Concurrent Offer Acceptance:** Fire `Promise.all([acceptOffer, acceptOffer])` -> exactly 1 succeeds, 1 fails (`409`), and only 1 `CONFIRMED` appointment exists in DB.
- **Concurrent Cascade (`offerNextCandidate` x 2):** Fire two simultaneous cascades on the same `slotId` -> partial unique index ensures at most 1 `PENDING` offer is created.

---

## 3. Quality Gates
- Every stage's new endpoints/services must pass their targeted tests before the Code0 checkpoint.
- No test may pass by mocking away the core transaction or uniqueness logic; DB constraints must be tested against real MongoDB/ReplSet behavior.
