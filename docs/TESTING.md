# SlotRescue – Testing Documentation

## 1. Test Stack & Environment
- **Runner:** Vitest (`v5.1.2`)
- **HTTP Assertions:** Supertest against `server/app.js`
- **Database:** `mongodb-memory-server` (`MongoMemoryReplSet` 1-node replica set for real MongoDB ACID transactions, partial unique indexes, and aggregation pipelines)

## 2. Running Tests

```bash
cd server
npm test
```

## 3. Test Suite Coverage

| File | Scope | Key Scenarios Tested |
| :--- | :--- | :--- |
| `tests/auth.test.js` | Authentication & RBAC (9 tests) | Patient registration (forced `PATIENT` role), duplicate email `409`, Zod `400` validation, login `200`/`401`, disabled user `403`, `/auth/me` `200`/`401`/`403`, profile update without role escalation, `authorize('ADMIN')`, `Appointment` partial unique index |
| `tests/servicesAndAppointments.test.js` | Services, Slots & Bookings (4 tests) | Admin service CRUD (`403` for patient), batch slot generation & duplicate skipping, `409` on editing/deleting `BOOKED` slots, concurrent double-booking (`Promise.all` -> `201` + `409`), overlapping patient appointments (`409`), cancellation ownership (`403`) & duplicate cancel (`409`) |
| `tests/waitlist.test.js` | Waiting-List Management (3 tests) | Full-fit time-window matching (`isSlotMatchingWaitlist`), past-date rejection, concurrent overlapping join (`201` + `409`), non-overlapping window & different-date allowance, ownership (`403`), cancellation & re-join, FIFO admin monitoring |
| `tests/recoveryEngine.test.js` | Core Recovery Engine (8 tests) | Conflict exclusion + FIFO selection + `acceptOffer`, decline cascade + no-reoffer guard + `AVAILABLE` fallback, `410 Gone` on expired offer + `runLifecycleSweep` cascade, `OFFERED` waitlist-cancel cascade, concurrent `offerNextCandidate` partial unique index, late-cancellation lead-time cutoff, concurrent `declineOffer` (`200` + `409`), past-slot accept (`409`), lifecycle sweep (`EXPIRED` slots/waitlist, `COMPLETED` appointments) |
| `tests/analyticsAndNotifications.test.js` | Analytics & Notifications (3 tests) | Empty-DB `0%` recovery rate, `PATIENT` `403` guard, multi-slot MongoDB aggregation accuracy (`recoveryAttempted` denominator), per-service breakdown, activity logs filter, notification creation & ownership (`404`), `markRead` & `markAllRead` |
| `tests/e2eWorkflowAndUtils.test.js` | Unit Utils & Full E2E (3 tests) | `timeUtils.js` (`Asia/Kolkata` DST-safe UTC conversion), `/health` `200`, `404` route handler, invalid `ObjectId` `400`, full E2E workflow (register -> service -> slots -> book -> waitlist -> cancel -> decline -> accept -> `100%` recovery rate) |
