# Code0 Usage & Evaluation Log

Code0 was used in VS Code at every stage boundary to independently inspect the codebase, identify contradictions or edge cases, and guide targeted improvements.

---

## Activity 1 — Stage 0: Specification & Cross-Document Consistency Review
- **What was requested:** Cross-check `PROJECT_SPEC.md`, `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `API_SPECIFICATION.md`, `DEVELOPMENT_ROADMAP.md`, and `TESTING_STRATEGY.md` for contradictions and underspecified behaviors.
- **What Code0 suggested:**
  - Fix slot status enum mismatch (`CANCELLED_UNRECOVERABLE` vs `EXPIRED`) and phantom `RECOVERED` slot status.
  - Standardize `RECOVERY_OFFER_TTL_MINUTES` and `410 Gone` for expired offer acceptance.
  - Define owner for time-based lifecycle transitions (`lifecycleJob.js`), cascade lead-time re-check, full-fit time-window matching, `CLINIC_TIMEZONE`, `recoveryAttempted` denominator, and transactional waitlist duplicate guard.
- **Independently checked:** Verified every enum, env var, and state transition across all 6 markdown specs.
- **What was changed:** Updated all 6 specification documents before writing any application code.
- **Outcome:** Eliminated ambiguity and prevented mid-development schema/API drift.

---

## Activity 2 — Stage 1: Project Initialization & Dependency Hygiene
- **What was requested:** Evaluate initialized `server/` and `client/` structure, `package.json` dependencies, `env.js`, CORS, error middleware, and Vite setup.
- **What Code0 suggested:** Flagged fragile `"slotrescue": "file:.."` self-dependency in `server/package.json` and `client/package.json`, and noted `express-rate-limit` for auth routes.
- **Independently checked:** Inspected both `package.json` files and confirmed the accidental self-dependency; verified `express-rate-limit` was planned for Stage 2 auth routes.
- **What was changed:** Removed `"slotrescue": "file:.."` from both `package.json` files and regenerated clean lockfiles (`31c4da1`), then added `express-rate-limit` in Stage 2.
- **Outcome:** Clean, portable dependency trees with zero broken symlinks.

---

## Activity 3 — Stage 4 & Stage 5: Recovery Engine Deep Technical Review
- **What was requested:** Audit `recoveryService.js`, `waitlistService.js`, `appointmentService.js`, and `lifecycleJob.js` for race conditions, transaction boundaries, invalid state transitions, and missing tests.
- **What Code0 suggested:**
  - Noted `offerNextCandidate` threw `409` if locking a candidate waitlist entry missed, which could abort an enclosing `declineOffer` transaction.
  - Recommended adding tests for `runLifecycleSweep` waitlist expiration, `acceptOffer` on past-start slots, and concurrent `declineOffer`.
- **Independently checked:** Traced `offerNextCandidate` inside `declineOffer` and verified that skipping a contended candidate in the loop is safer than throwing `409`.
- **What was changed:** Refactored `offerNextCandidate` to lock `WaitlistEntry` inside the candidate loop (`continue` on miss) and added the recommended edge-case tests (`70ad051`).
- **Outcome:** All 24 tests (including concurrency and lifecycle sweep) passed.

---

## Activity 4 — Stage 6: Frontend Integration & Countdown Safety
- **What was requested:** Inspect React components, `AuthContext`, Axios interceptors, role-based routing, and `useCountdown`.
- **What Code0 suggested:** Guard `useCountdown` against malformed `expiresAt` / `serverNow` strings, and questioned whether `403`/`409` should be handled in the Axios interceptor.
- **Independently checked:** Verified `useCountdown` would output `NaN:NaN` on invalid dates; confirmed `403`/`409` are intentionally bubbled to page-level `getErrorMessage(err)` to display contextual messages.
- **What was changed:** Added `Number.isNaN` validation in `useCountdown.js` returning `--:--` (`c88fd28`); kept `403`/`409` page-level handling.
- **Outcome:** Resilient countdown UI and clean client production build.

---

## Activity 5 — Stage 7: Analytics & Notifications Verification
- **What was requested:** Inspect MongoDB aggregation pipelines, `recoveryRate` accuracy, notification ownership, and pagination.
- **What Code0 suggested:** Confirmed aggregation accuracy and ownership checks; suggested minor variable naming and Redis caching optimizations.
- **Independently checked:** Verified `unrecoveredSlots` (`{ status: 'EXPIRED', isRecovered: false }`) cannot double-count recovered slots (`BOOKED`) and determined Redis caching is unnecessary at clinic scale.
- **What was changed:** Kept existing clean MongoDB aggregations and indexes; logged rationale in `CODE0_ACCEPTED_SUGGESTIONS.md`.
- **Outcome:** 27/27 automated tests passing with verified aggregation accuracy.
