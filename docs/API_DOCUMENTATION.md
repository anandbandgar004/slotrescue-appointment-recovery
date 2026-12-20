# SlotRescue – API Documentation

**Base URL:** `/api/v1`  
**Content-Type:** `application/json`  
**Authentication:** `Authorization: Bearer <jwt_token>`

All responses follow a consistent JSON envelope:
```json
{ "success": true, "message": "...", "data": { ... } }
```
Error responses:
```json
{ "success": false, "message": "...", "errors": [{ "field": "...", "message": "..." }] }
```

---

## 1. Health Check
- `GET /health` *(Public)* — Returns API status, environment, MongoDB connection state, and uptime.

## 2. Authentication (`/auth`)
- `POST /auth/register` *(Public, rate-limited)* — Body: `{ name, email, password, phone? }`. Always creates `role: "PATIENT"`. Returns `201` with `{ user, token }`.
- `POST /auth/login` *(Public, rate-limited)* — Body: `{ email, password }`. Rejects `isActive: false` with `403`. Returns `200` with `{ user, token }`.
- `GET /auth/me` *(Auth)* — Returns `{ user }`.
- `PATCH /auth/me` *(Auth)* — Body: `{ name?, phone? }`. Updates own profile.

## 3. Clinic Services (`/services`)
- `GET /services` *(Public / Optional Auth)* — Returns active services (`?includeInactive=true` for `ADMIN`).
- `POST /services` *(`ADMIN`)* — Body: `{ name, category, description, durationMinutes }`. Returns `201`.
- `PATCH /services/:id` *(`ADMIN`)* — Body: `{ name?, category?, description?, durationMinutes?, isActive? }`.

## 4. Appointment Slots (`/slots`)
- `GET /slots` *(Auth)* — Query: `serviceId?, date?, status?, page?, limit?`. Patients see only future `AVAILABLE` slots.
- `POST /slots/generate` *(`ADMIN`)* — Body: `{ serviceId, date, startTime, endTime, intervalMinutes? }`. Converts clinic-local times (`CLINIC_TIMEZONE`) to UTC and skips existing duplicates.
- `PATCH /slots/:id` *(`ADMIN`)* — Body: `{ status: "AVAILABLE" | "EXPIRED" }`. Rejects `BOOKED`/`RECOVERING` with `409`.
- `DELETE /slots/:id` *(`ADMIN`)* — Deletes unbooked `AVAILABLE`/`EXPIRED` slot (`409` if `BOOKED`/`RECOVERING`).

## 5. Appointments (`/appointments`)
- `POST /appointments` *(`PATIENT`)* — Body: `{ slotId }`. Transactional booking; returns `409` on double-booking or overlapping confirmed appointment.
- `GET /appointments/my` *(`PATIENT`)* — Query: `status?, page?, limit?`.
- `GET /appointments` *(`ADMIN`)* — Query: `status?, serviceId?, wasRecovered?, date?, page?, limit?`.
- `POST /appointments/:id/cancel` *(`PATIENT` owner or `ADMIN`)* — Body: `{ reason? }`. Cancels future `CONFIRMED` appointment; if `slot.startTime - now > MIN_RECOVERY_LEAD_MINUTES`, transitions slot to `RECOVERING` and triggers recovery offer.

## 6. Waiting List (`/waitlist`)
- `POST /waitlist` *(`PATIENT`)* — Body: `{ serviceId, preferredDates[], preferredTimeStart, preferredTimeEnd, notes? }`. Transactional duplicate-overlap guard (`409`).
- `GET /waitlist/my` *(`PATIENT`)* — Query: `status?, page?, limit?`.
- `DELETE /waitlist/:id` *(`PATIENT` owner)* — Cancels `ACTIVE`/`OFFERED` entry; if `OFFERED`, cancels pending offer and cascades immediately.
- `GET /waitlist` *(`ADMIN`)* — Query: `status?, serviceId?, date?, page?, limit?`. Sorted by `priorityScore: -1, createdAt: 1, _id: 1`.

## 7. Recovery Offers (`/offers`)
- `GET /offers/my` *(`PATIENT`)* — Query: `status?, page?, limit?`. Includes `serverNow` for countdown sync.
- `POST /offers/:id/accept` *(`PATIENT` owner)* — Transactional acceptance. Returns `410 Gone` if expired, `409 Conflict` if already resolved or slot unavailable.
- `POST /offers/:id/decline` *(`PATIENT` owner)* — Declines offer, returns waitlist entry to `ACTIVE`, and cascades to next eligible candidate.
- `GET /offers` *(`ADMIN`)* — Query: `status?, serviceId?, page?, limit?`.

## 8. Notifications (`/notifications`)
- `GET /notifications/my` *(Auth)* — Query: `page?, limit?`. Returns `{ items, unreadCount, pagination }`.
- `PATCH /notifications/:id/read` *(Auth owner)* — Marks single notification read (`404` if not owner).
- `PATCH /notifications/read-all` *(Auth)* — Marks all unread notifications read.

## 9. Admin Analytics & Audit (`/admin`)
- `GET /admin/analytics` *(`ADMIN`)* — Returns MongoDB-aggregated slot, appointment, waitlist, offer, unrecovered slot, `recoveryRate`, and `serviceBreakdown` metrics.
- `GET /admin/activity-logs` *(`ADMIN`)* — Query: `action?, entityType?, page?, limit?`.
