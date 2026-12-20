# SlotRescue – Intelligent Appointment Cancellation Recovery Platform

## 1. Project Overview

### 1.1 Problem Statement
Clinics, diagnostic centers, and consultation services routinely lose appointment capacity when patients cancel at short notice. Simultaneously, other patients are waiting for earlier appointments. Manual staff outreach (phone calls, checking availability, assigning cancelled slots) is slow, error-prone, and frequently leaves valuable slots unfilled despite active demand.

### 1.2 Proposed Solution
**SlotRescue** is an intelligent appointment cancellation recovery platform built on the MERN stack (MongoDB, Express.js, React.js, Node.js). When a patient cancels an appointment, the recovery engine automatically:
1. Releases the underlying appointment slot into a `RECOVERING` state.
2. Evaluates active waiting-list entries matching the service, date, and preferred time window.
3. Excludes patients who already have conflicting confirmed appointments.
4. Ranks eligible candidates using a deterministic priority order.
5. Issues a time-limited, server-enforced recovery offer to the top candidate.
6. Advances automatically to the next eligible candidate if the offer is declined or expires.
7. Marks the slot as `BOOKED` with `isRecovered: true` (and the new appointment with `wasRecovered: true`) upon acceptance, or `AVAILABLE` if no eligible candidate remains.

SlotRescue is purpose-built for **appointment cancellation recovery**, not a generic hospital/EHR management system.

---

## 2. User Roles

| Role | Code | Primary Responsibilities |
| :--- | :--- | :--- |
| **Patient** | `PATIENT` | Register/login, browse services & available slots, book/cancel appointments, join/manage waiting-list entries with date & time preferences, receive and respond (accept/decline) to time-limited recovery offers, view notifications and appointment history. |
| **Administrator** | `ADMIN` | Secure login, manage clinic services (CRUD + activate/deactivate), generate and manage appointment slots, monitor all/cancelled/recovered appointments, monitor waiting-list entries and recovery offers (active/expired/declined), view recovery analytics and activity audit logs. |

---

## 3. Functional Requirements

### 3.1 Patient Features
- **Authentication & Profile:** Register, login, JWT-based session persistence, view profile and appointment history.
- **Service & Slot Discovery:** View active clinic services (duration, description, category) and browse `AVAILABLE` appointment slots filtered by service and date.
- **Appointment Management:** Book an available slot, view upcoming and past appointments, cancel eligible `CONFIRMED` appointments (triggering the recovery engine).
- **Waiting List:** Join a waiting list for a specific service with preferred date(s) and time range(s) when no suitable slot is available; view waiting-list status (`ACTIVE`, `OFFERED`, `FULFILLED`, `CANCELLED`, `EXPIRED`); cancel active waiting-list entries.
- **Recovery Offers & Notifications:** Receive in-app notifications and recovery offers; view live server-synced expiration countdown; accept or decline offers; view recovered appointments.

### 3.2 Administrator Features
- **Service Management:** Create, edit, and deactivate clinic services.
- **Slot Management:** Generate single or batch appointment slots for a service, view slot statuses (`AVAILABLE`, `BOOKED`, `RECOVERING`, `EXPIRED`), and manage slot availability.
- **Operational Monitoring:** View all appointments, cancelled appointments, waiting-list entries, active recovery offers, expired/declined offers, recovered appointments, and unrecovered slots.
- **Analytics & Audit:** View real-time MongoDB-aggregated recovery analytics (including recovery rate) and an immutable `ActivityLog` audit trail.

### 3.3 Core Recovery Engine (14-Step Requirement)
1. Detect appointment cancellation (`CONFIRMED` -> `CANCELLED`).
2. Identify the associated `AppointmentSlot`.
3. Release the slot for recovery (`BOOKED` -> `RECOVERING`) if its start time is still in the future and meets recovery lead-time rules.
4. Query active waiting-list entries (`status: ACTIVE`).
5. Match service, preferred date, and preferred time window (`slot.startTimeHHmm >= entry.preferredTimeStart` and `slot.endTimeHHmm <= entry.preferredTimeEnd`).
6. Exclude patients with conflicting `CONFIRMED` appointments overlapping the slot window (and patients who already declined/expired an offer for this exact slot).
7. Apply deterministic waiting-list priority.
8. Create a time-limited `RecoveryOffer` (`PENDING`, `expiresAt = now + RECOVERY_OFFER_TTL_MINUTES`) for the highest-priority eligible customer.
9. Enforce a database-level partial unique constraint preventing more than one `PENDING` offer per slot.
10. Allow the offered patient to accept or decline.
11. Expire offers via `node-cron` lifecycle job **and** validate `expiresAt > now` server-side inside the accept/decline API.
12. Automatically cascade to the next eligible waiting-list candidate when an offer is declined or expires, re-checking `slot.startTime > now + MIN_RECOVERY_LEAD_MINUTES` on every cascade.
13. Mark the slot as `BOOKED` (with `isRecovered: true` / appointment `wasRecovered: true`) and waitlist entry as `FULFILLED` when accepted.
14. Return the slot to `AVAILABLE` if no eligible candidate remains.

---

## 4. Non-Functional Requirements

- **Data Consistency & Concurrency:** Zero double-bookings. All booking, cancellation, and offer-acceptance state transitions use MongoDB multi-document transactions + atomic conditional updates + unique partial indexes.
- **Security:** Passwords hashed with `bcrypt` (cost factor >= 10), stateless JWT auth with role-based access control (RBAC), strict request validation via `zod`, CORS allowlist, Helmet security headers, and no client-trusted timestamps or user IDs.
- **Reliability:** Server-side `expiresAt` validation ensures expired offers can never be accepted even between cron ticks.
- **Usability & Responsiveness:** Clean healthcare SaaS UI (white/light-gray surfaces, deep navy navigation, teal/green accents) responsive across desktop, tablet, and mobile, with clear loading, empty, validation, and error states.
- **Maintainability:** Modular separation (`routes` -> `controllers` -> `services` -> `models`), centralized error handling, and automated test suite.

---

## 5. Business Rules & Ambiguity Resolutions

1. **Duplicate Waiting-List Prevention:** A patient cannot have more than one `ACTIVE` or `OFFERED` waiting-list entry for the **same service and overlapping preferred date/time**. Different services or non-overlapping dates are allowed. The check-and-insert runs inside a Mongoose transaction to prevent concurrent duplicate joins.
2. **Cancellation Eligibility:** Only `CONFIRMED` appointments whose `slot.startTime` is in the future (at least `MIN_RECOVERY_LEAD_MINUTES`, default 15 minutes, before start) can trigger recovery (`recoveryAttempted: true`). Past appointments cannot be cancelled. Late cancellations below the lead-time threshold cancel the appointment without entering `RECOVERING`.
3. **Deterministic Waitlist Priority:**
   - Primary sort: `priorityScore` descending (default `0`; extensible for urgency if needed, keeping fairness deterministic).
   - Secondary sort: `createdAt` ascending (First-In, First-Out / FIFO).
   - Tie-breaker: `_id` ascending.
4. **Offer Expiration Window (TTL):** Default `15 minutes` (`RECOVERY_OFFER_TTL_MINUTES`), unless the slot starts sooner than 15 minutes, in which case `expiresAt = min(now + TTL, slot.startTime)`.
5. **Re-offering Guard & Cascade Lead-Time Check:** A patient who already `DECLINED` or `EXPIRED` an offer for a specific `slotId` is excluded from receiving another offer for that same `slotId`. On every cascade, `offerNextCandidate` re-checks `slot.startTime > now + MIN_RECOVERY_LEAD_MINUTES`; if below threshold, the slot returns to `AVAILABLE` (or `EXPIRED` if past) and cascading stops.
6. **Waitlist Entry Lifecycle & Time-Window Semantics:** Full-fit matching applies (`slot.startTimeHHmm >= preferredTimeStart` and `slot.endTimeHHmm <= preferredTimeEnd`). While a patient holds a `PENDING` offer, their waitlist entry moves to `OFFERED` (preventing simultaneous conflicting offers). If they decline or the offer expires, the waitlist entry returns to `ACTIVE` (unless its preferred dates have all passed) so they remain eligible for other cancelled slots. If they accept, the waitlist entry becomes `FULFILLED`.
7. **Recovery Rate Formula:**
   $$\text{Recovery Rate (\%)} = \frac{\text{Recovered Appointments}}{\text{Cancelled Appointments with } \texttt{recoveryAttempted = true}} \times 100$$
   (Handled as `0%` when denominator is `0`. Late cancellations that never entered `RECOVERING` are tracked in `totalCancelled` but excluded from the recovery-rate denominator.)
8. **Clinic Timezone & MongoDB Transactions:** `CLINIC_TIMEZONE` (e.g., `Asia/Kolkata` or `UTC`) governs conversion of admin-entered local `YYYY-MM-DD` + `HH:mm` into UTC `Date` timestamps and daily waitlist expiry checks. MongoDB Atlas (replica set) natively supports multi-document ACID transactions; local development must use Atlas or a local replica set (`rs.initiate()`).

---

## 6. Known Technical Risks & Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| **Race condition on simultaneous offer acceptance / direct booking** | Double-booked slot | Use MongoDB ACID transactions + atomic `findOneAndUpdate` with preconditions (`status: 'PENDING'`, `expiresAt: { $gt: now }`, slot `status: 'RECOVERING'`) + partial unique index on `Appointments(slotId)` where `status === 'CONFIRMED'`. |
| **Cron job delay between ticks** | Patient attempts to accept an expired offer | Enforce `expiresAt > new Date()` inside the `acceptOffer` transaction itself; treat cron as eventual cleanup & cascade trigger. |
| **Local MongoDB standalone instance lacks transaction support** | `Transaction numbers are only allowed on a replica set` error | Use MongoDB Atlas for dev/prod (per spec), and document local replica-set setup if running locally. |
| **Timezone / date-boundary mismatches in slot matching** | Missed waitlist matches | Store all timestamps in UTC (`Date`), store preferred dates as normalized `YYYY-MM-DD` strings (clinic local date) or UTC day bounds consistently, and validate time ranges in `HH:mm` 24-hour format. |
| **Cascade loop / starvation** | Repeatedly offering to same invalid candidate | Exclude candidates with prior `DECLINED`/`EXPIRED` offers for the same `slotId`, and cap cascade depth per trigger with safe error logging. |
