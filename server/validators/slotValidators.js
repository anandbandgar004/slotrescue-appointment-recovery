import { z } from 'zod';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const generateSlotsSchema = z.object({
  body: z
    .object({
      serviceId: z.string().regex(OBJECT_ID_REGEX, 'Invalid service ID'),
      date: z.string().regex(DATE_REGEX, 'Date must be in YYYY-MM-DD format'),
      startTime: z.string().regex(HHMM_REGEX, 'startTime must be in HH:mm format'),
      endTime: z.string().regex(HHMM_REGEX, 'endTime must be in HH:mm format'),
      intervalMinutes: z.coerce.number().int().min(10).max(240).optional(),
    })
    .refine((data) => data.endTime > data.startTime, {
      message: 'endTime must be after startTime',
      path: ['endTime'],
    }),
});

export const listSlotsSchema = z.object({
  query: z.object({
    serviceId: z.string().regex(OBJECT_ID_REGEX, 'Invalid service ID').optional(),
    date: z.string().regex(DATE_REGEX, 'Date must be in YYYY-MM-DD format').optional(),
    status: z.enum(['AVAILABLE', 'BOOKED', 'RECOVERING', 'EXPIRED']).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
});

export const updateSlotSchema = z.object({
  params: z.object({
    id: z.string().regex(OBJECT_ID_REGEX, 'Invalid slot ID'),
  }),
  body: z.object({
    status: z.enum(['AVAILABLE', 'EXPIRED']),
  }),
});

export const slotIdParamSchema = z.object({
  params: z.object({
    id: z.string().regex(OBJECT_ID_REGEX, 'Invalid slot ID'),
  }),
});
