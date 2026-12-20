# SlotRescue – API Specification

Base URL: `/api/v1`  
Content-Type: `application/json`  
Auth Header: `Authorization: Bearer <token>`

Standard Response Envelope:
```json
// Success
{ "success": true, "message": "...", "data": { ... } }

// Error
{ "success": false, "message": "...", "errors": [ ... ] }
```

---

## 1. Health Check
- `GET /health` (Public) — Returns `{ status: 'ok', db: 'connected', uptime }`.

---

## 2. Authentication (`/auth`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/register` | Public | Register a new `PATIENT` account (`name, email, password, phone`). Returns `{ user, token }`. |
| `POST` | `/auth/login` | Public | Authenticate user (`email, password`). Rejects `isActive: false` with `403`. Returns `{ user, token }`. |
| `GET` | `/auth/me` | Authenticated | Return current authenticated user profile. |
| `PATCH` | `/auth/me` | Authenticated | Update own `name` or `phone`. |

---

## 3. Clinic Services (`/services`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/services` | Public / Auth | List services (Patients see `isActive: true`; Admins can pass `?includeInactive=true`). |
| `POST` | `/services` | `ADMIN` | Create a new service (`name, category, description, durationMinutes`). |
| `PATCH` | `/services/:id` | `ADMIN` | Update service fields or `isActive` status. |

---

## 4. Appointment Slots (`/slots`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/slots` | Authenticated | List slots filtered by `serviceId`, `date`, `status` (Patients default to `AVAILABLE` future slots). |
| `POST` | `/slots/generate` | `ADMIN` | Generate slots for a `serviceId`, `date`, `startTime` (`HH:mm`), `endTime` (`HH:mm`), and optional `intervalMinutes`. |
| `PATCH` | `/slots/:id` | `ADMIN` | Update slot status (only when `AVAILABLE` or `EXPIRED`; rejects `BOOKED`/`RECOVERING` with `409`). |
| `DELETE` | `/slots/:id` | `ADMIN` | Delete an `AVAILABLE` unbooked slot. |

---

## 5. Appointments (`/appointments`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/appointments` | `PATIENT` | Book an `AVAILABLE` slot (`{ slotId }`). Runs inside transaction; returns `409 Conflict` if already booked or patient has overlapping appointment. |
| `GET` | `/appointments/my` | `PATIENT` | List patient's upcoming and past appointments (`?status=&page=&limit=`). |
| `GET` | `/appointments` | `ADMIN` | List all appointments with filters (`status, serviceId, wasRecovered, date, page, limit`). |
| `POST` | `/appointments/:id/cancel` | `PATIENT` (owner) or `ADMIN` | Cancel a `CONFIRMED` future appointment (`{ reason }`). Triggers Recovery Engine. |

---

## 6. Waiting List (`/waitlist`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/waitlist` | `PATIENT` | Join waitlist (`serviceId, preferredDates[], preferredTimeStart, preferredTimeEnd, notes`). Transactional; rejects duplicate overlapping active entries (`409`). |
| `GET` | `/waitlist/my` | `PATIENT` | List patient's waitlist entries and statuses (`?page=&limit=`). |
| `DELETE` | `/waitlist/:id` | `PATIENT` (owner) | Cancel an `ACTIVE` or `OFFERED` waitlist entry (if `OFFERED`, expires/cancels pending offer and cascades). |
| `GET` | `/waitlist` | `ADMIN` | Monitor all waitlist entries (`?status=&serviceId=&page=&limit=`). |

---

## 7. Recovery Offers (`/offers`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/offers/my` | `PATIENT` | List patient's recovery offers (`?status=&page=&limit=`) with server `expiresAt` and `serverNow`. |
| `POST` | `/offers/:id/accept` | `PATIENT` (owner) | Accept a `PENDING` offer. Validates `expiresAt > now` inside transaction (`410 Gone` if expired; `409 Conflict` if already resolved or slot not `RECOVERING`); creates `CONFIRMED` recovered appointment; marks slot `BOOKED` (`isRecovered: true`). |
| `POST` | `/offers/:id/decline` | `PATIENT` (owner) | Decline a `PENDING` offer. Returns waitlist entry to `ACTIVE` and triggers next-candidate offer. |
| `GET` | `/offers` | `ADMIN` | Monitor all recovery offers (`?status=PENDING|ACCEPTED|DECLINED|EXPIRED&page=&limit=`). |

---

## 8. Notifications (`/notifications`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/notifications/my` | Authenticated | Get user's notifications (`?page=&limit=`) + `unreadCount`. |
| `PATCH` | `/notifications/:id/read` | Authenticated (owner) | Mark single notification as read. |
| `PATCH` | `/notifications/read-all` | Authenticated | Mark all notifications as read. |

---

## 9. Analytics & Audit (`/admin`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/admin/analytics` | `ADMIN` | Real-time MongoDB aggregations: total slots, confirmed, cancelled, recovered, recovery rate (%), waitlist size, pending/expired/declined offers, unrecovered slots, and per-service breakdown. |
| `GET` | `/admin/activity-logs` | `ADMIN` | Paginated `ActivityLog` history (`?action=&entityType=&page=&limit=`). |
