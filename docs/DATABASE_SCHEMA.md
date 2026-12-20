# SlotRescue – Database Schema Specification

All collections reside in MongoDB Atlas and are modeled with Mongoose (`timestamps: true` enabled on all schemas).

---

## 1. Entity-Relationship Overview

```text
Users (1) ───────────< (N) Appointments (N) >─────────── (1) AppointmentSlots
  │                                                             │
  │ (1)                                                     (N) │
  ▼                                                             ▼
WaitlistEntries (N) ──> Services (1) <────────────────── AppointmentSlots
  │
  │ (1)
  ▼
RecoveryOffers (N) >─── (1) AppointmentSlots
```

- **Users** -> **Appointments** (1:N, `patientId`)
- **Users** -> **WaitlistEntries** (1:N, `patientId`)
- **Users** -> **RecoveryOffers** (1:N, `patientId`)
- **Users** -> **Notifications** (1:N, `userId`)
- **Services** -> **AppointmentSlots** (1:N, `serviceId`)
- **Services** -> **WaitlistEntries** (1:N, `serviceId`)
- **AppointmentSlots** -> **Appointments** (1:N historical, **at most 1 `CONFIRMED`** via partial unique index)
- **AppointmentSlots** -> **RecoveryOffers** (1:N historical, **at most 1 `PENDING`** via partial unique index)
- **WaitlistEntries** -> **RecoveryOffers** (1:N, `waitlistEntryId`)

---

## 2. Collection Definitions

### 2.1 `users` (`User`)
| Field | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Primary Key | Auto-generated |
| `name` | `String` | Required, trim, min 2, max 80 | Full name |
| `email` | `String` | Required, unique, lowercase, trim | Auth identifier |
| `passwordHash` | `String` | Required, `select: false` | bcrypt hash |
| `phone` | `String` | Optional, trim | Contact number |
| `role` | `String` | Enum: `['PATIENT', 'ADMIN']`, default `'PATIENT'` | RBAC role |
| `isActive` | `Boolean` | Default `true` | Soft disable |
| `createdAt` / `updatedAt` | `Date` | Auto | Timestamps |

**Indexes:**
- `{ email: 1 }` (unique)
- `{ role: 1 }`

---

### 2.2 `services` (`Service`)
| Field | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Primary Key | |
| `name` | `String` | Required, unique, trim, max 100 | e.g., "General Consultation" |
| `category` | `String` | Required, trim, max 60 | e.g., "Diagnostics", "Primary Care" |
| `description` | `String` | Required, max 500 | Service details |
| `durationMinutes` | `Number` | Required, min 10, max 240 | Slot length |
| `isActive` | `Boolean` | Default `true` | Soft deactivate |
| `createdAt` / `updatedAt` | `Date` | Auto | Timestamps |

**Indexes:**
- `{ name: 1 }` (unique)
- `{ isActive: 1, category: 1 }`

---

### 2.3 `appointmentslots` (`AppointmentSlot`)
| Field | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Primary Key | |
| `serviceId` | `ObjectId` | Ref `'Service'`, required | |
| `date` | `String` | Required, format `YYYY-MM-DD` | Normalized clinic date for fast waitlist matching |
| `startTime` | `Date` | Required | UTC timestamp of slot start |
| `endTime` | `Date` | Required | UTC timestamp of slot end |
| `startTimeHHmm` | `String` | Required, `HH:mm` (24h) | Clinic-local start time for window matching |
| `endTimeHHmm` | `String` | Required, `HH:mm` (24h) | Clinic-local end time for full-fit window matching |
| `status` | `String` | Enum: `['AVAILABLE', 'BOOKED', 'RECOVERING', 'EXPIRED']`, default `'AVAILABLE'` | Lifecycle state |
| `isRecovered` | `Boolean` | Default `false` | True if filled via recovery offer |
| `createdBy` | `ObjectId` | Ref `'User'`, required | Admin who generated slot |
| `createdAt` / `updatedAt` | `Date` | Auto | Timestamps |

**Indexes:**
- `{ serviceId: 1, startTime: 1 }` (unique — prevents duplicate identical slots)
- `{ serviceId: 1, status: 1, date: 1, startTime: 1 }` (availability & matching queries)

---

### 2.4 `appointments` (`Appointment`)
| Field | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Primary Key | |
| `slotId` | `ObjectId` | Ref `'AppointmentSlot'`, required | |
| `serviceId` | `ObjectId` | Ref `'Service'`, required | Denormalized for fast queries |
| `patientId` | `ObjectId` | Ref `'User'`, required | |
| `status` | `String` | Enum: `['CONFIRMED', 'CANCELLED', 'COMPLETED']`, default `'CONFIRMED'` | |
| `wasRecovered` | `Boolean` | Default `false` | True if booked via RecoveryOffer |
| `recoveryAttempted` | `Boolean` | Default `false` | True if cancellation entered `RECOVERING` (analytics denominator) |
| `recoveryOfferId` | `ObjectId` | Ref `'RecoveryOffer'`, default `null` | Link to winning offer |
| `cancelledAt` | `Date` | Default `null` | Server timestamp |
| `cancellationReason` | `String` | Max 300, default `''` | Optional reason |
| `createdAt` / `updatedAt` | `Date` | Auto | Timestamps |

**Indexes:**
- `{ slotId: 1 }` with `unique: true, partialFilterExpression: { status: 'CONFIRMED' }` (**Prevents double-booking at DB level**)
- `{ patientId: 1, status: 1, createdAt: -1 }`
- `{ status: 1, cancelledAt: -1 }`

---

### 2.5 `waitlistentries` (`WaitlistEntry`)
| Field | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Primary Key | |
| `patientId` | `ObjectId` | Ref `'User'`, required | |
| `serviceId` | `ObjectId` | Ref `'Service'`, required | |
| `preferredDates` | `[String]` | Required, non-empty `YYYY-MM-DD` array | Dates patient can attend |
| `preferredTimeStart` | `String` | Required, `HH:mm` (e.g. `'09:00'`) | Start of preferred daily window |
| `preferredTimeEnd` | `String` | Required, `HH:mm` (e.g. `'17:00'`) | End of preferred daily window |
| `priorityScore` | `Number` | Default `0` | Deterministic ranking weight |
| `status` | `String` | Enum: `['ACTIVE', 'OFFERED', 'FULFILLED', 'CANCELLED', 'EXPIRED']`, default `'ACTIVE'` | |
| `notes` | `String` | Max 300, default `''` | Optional patient note |
| `resolvedAt` | `Date` | Default `null` | Set when `FULFILLED`, `CANCELLED`, or `EXPIRED` |
| `createdAt` / `updatedAt` | `Date` | Auto | FIFO tie-breaker (`createdAt` asc) |

**Indexes:**
- `{ serviceId: 1, status: 1, priorityScore: -1, createdAt: 1 }` (recovery candidate lookup)
- `{ patientId: 1, status: 1 }`

*Business-rule duplicate guard:* Enforced in `waitlistService` before insert: reject if patient already has an `ACTIVE` or `OFFERED` entry for the same `serviceId` with overlapping `preferredDates` and overlapping `[preferredTimeStart, preferredTimeEnd]`.

---

### 2.6 `recoveryoffers` (`RecoveryOffer`)
| Field | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Primary Key | |
| `slotId` | `ObjectId` | Ref `'AppointmentSlot'`, required | |
| `serviceId` | `ObjectId` | Ref `'Service'`, required | |
| `patientId` | `ObjectId` | Ref `'User'`, required | |
| `waitlistEntryId` | `ObjectId` | Ref `'WaitlistEntry'`, required | |
| `cancelledAppointmentId` | `ObjectId` | Ref `'Appointment'`, required | Originating cancellation |
| `status` | `String` | Enum: `['PENDING', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'CANCELLED']`, default `'PENDING'` | |
| `expiresAt` | `Date` | Required | Server-computed expiration timestamp |
| `respondedAt` | `Date` | Default `null` | When accepted/declined |
| `createdAt` / `updatedAt` | `Date` | Auto | Timestamps |

**Indexes:**
- `{ slotId: 1 }` with `unique: true, partialFilterExpression: { status: 'PENDING' }` (**Prevents multiple active offers for the same slot**)
- `{ status: 1, expiresAt: 1 }` (cron expiration sweep)
- `{ patientId: 1, status: 1, createdAt: -1 }`
- `{ slotId: 1, patientId: 1, status: 1 }` (exclude prior declined/expired patients for this slot)

---

### 2.7 `notifications` (`Notification`)
| Field | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Primary Key | |
| `userId` | `ObjectId` | Ref `'User'`, required | Recipient |
| `type` | `String` | Enum: `['BOOKING_CONFIRMED', 'APPOINTMENT_CANCELLED', 'RECOVERY_OFFER', 'OFFER_ACCEPTED', 'OFFER_EXPIRED', 'SYSTEM']` | |
| `title` | `String` | Required, max 120 | |
| `message` | `String` | Required, max 500 | |
| `relatedEntityId` | `ObjectId` | Optional | Offer or Appointment ID |
| `isRead` | `Boolean` | Default `false` | |
| `createdAt` / `updatedAt` | `Date` | Auto | |

**Indexes:**
- `{ userId: 1, isRead: 1, createdAt: -1 }`

---

### 2.8 `activitylogs` (`ActivityLog`)
| Field | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Primary Key | |
| `actorId` | `ObjectId` | Ref `'User'`, default `null` | `null` for system/cron actions |
| `action` | `String` | Required | e.g., `'APPOINTMENT_CANCELLED'`, `'OFFER_CREATED'`, `'OFFER_ACCEPTED'`, `'OFFER_EXPIRED'` |
| `entityType` | `String` | Required | `'Appointment'`, `'RecoveryOffer'`, `'AppointmentSlot'`, `'Service'`, `'WaitlistEntry'` |
| `entityId` | `ObjectId` | Required | |
| `details` | `Object` | Default `{}` | Structured metadata |
| `createdAt` | `Date` | Auto | Immutable audit timestamp |

**Indexes:**
- `{ createdAt: -1 }`
- `{ entityType: 1, entityId: 1 }`
