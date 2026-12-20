import { z } from 'zod';

export const createServiceSchema = z.object({
  body: z.object({
    name: z.string({ required_error: 'Service name is required' }).trim().min(2).max(100),
    category: z.string({ required_error: 'Category is required' }).trim().min(2).max(60),
    description: z.string({ required_error: 'Description is required' }).trim().min(5).max(500),
    durationMinutes: z.coerce.number().int().min(10).max(240),
  }),
});

export const updateServiceSchema = z.object({
  params: z.object({
    id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid service ID'),
  }),
  body: z
    .object({
      name: z.string().trim().min(2).max(100).optional(),
      category: z.string().trim().min(2).max(60).optional(),
      description: z.string().trim().min(5).max(500).optional(),
      durationMinutes: z.coerce.number().int().min(10).max(240).optional(),
      isActive: z.boolean().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided for update',
    }),
});
