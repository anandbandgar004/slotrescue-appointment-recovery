import { z } from 'zod';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const bookAppointmentSchema = z.object({
  body: z.object({
    slotId: z.string().regex(OBJECT_ID_REGEX, 'Invalid slot ID'),
  }),
});

export const cancelAppointmentSchema = z.object({
  params: z.object({
    id: z.string().regex(OBJECT_ID_REGEX, 'Invalid appointment ID'),
  }),
  body: z.object({
    reason: z.string().trim().max(300).optional().default(''),
  }),
});

export const listMyAppointmentsSchema = z.object({
  query: z.object({
    status: z.enum(['CONFIRMED', 'CANCELLED', 'COMPLETED']).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
});

export const listAdminAppointmentsSchema = z.object({
  query: z.object({
    status: z.enum(['CONFIRMED', 'CANCELLED', 'COMPLETED']).optional(),
    serviceId: z.string().regex(OBJECT_ID_REGEX, 'Invalid service ID').optional(),
    wasRecovered: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
    date: z.string().regex(DATE_REGEX, 'Date must be in YYYY-MM-DD format').optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
});
