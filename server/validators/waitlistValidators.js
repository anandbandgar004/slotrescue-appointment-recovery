import { z } from 'zod';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const joinWaitlistSchema = z.object({
  body: z
    .object({
      serviceId: z.string().regex(OBJECT_ID_REGEX, 'Invalid service ID'),
      preferredDates: z
        .array(z.string().regex(DATE_REGEX, 'Each preferred date must be YYYY-MM-DD'))
        .min(1, 'At least one preferred date is required')
        .max(30, 'Cannot select more than 30 preferred dates'),
      preferredTimeStart: z
        .string()
        .regex(HHMM_REGEX, 'preferredTimeStart must be in 24h HH:mm format'),
      preferredTimeEnd: z
        .string()
        .regex(HHMM_REGEX, 'preferredTimeEnd must be in 24h HH:mm format'),
      notes: z.string().trim().max(300).optional().default(''),
    })
    .refine((data) => data.preferredTimeEnd > data.preferredTimeStart, {
      message: 'preferredTimeEnd must be after preferredTimeStart',
      path: ['preferredTimeEnd'],
    }),
});

export const listMyWaitlistSchema = z.object({
  query: z.object({
    status: z.enum(['ACTIVE', 'OFFERED', 'FULFILLED', 'CANCELLED', 'EXPIRED']).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
});

export const listAdminWaitlistSchema = z.object({
  query: z.object({
    status: z.enum(['ACTIVE', 'OFFERED', 'FULFILLED', 'CANCELLED', 'EXPIRED']).optional(),
    serviceId: z.string().regex(OBJECT_ID_REGEX, 'Invalid service ID').optional(),
    date: z.string().regex(DATE_REGEX, 'Date must be YYYY-MM-DD').optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
});

export const waitlistIdParamSchema = z.object({
  params: z.object({
    id: z.string().regex(OBJECT_ID_REGEX, 'Invalid waitlist entry ID'),
  }),
});
