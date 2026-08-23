import { z } from 'zod';

const timeString = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be in HH:MM 24h format');

const weeklySlotSchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),
    startTime: timeString,
    endTime: timeString,
  })
  .refine((slot) => slot.startTime < slot.endTime, {
    message: 'startTime must be before endTime',
  });

const exceptionSchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'),
    isAvailable: z.boolean(),
    startTime: timeString.optional(),
    endTime: timeString.optional(),
    reason: z.string().max(200).trim().optional(),
  })
  .refine(
    (ex) => {
      if (ex.isAvailable) {
        return ex.startTime !== undefined && ex.endTime !== undefined;
      }
      return true;
    },
    { message: 'startTime and endTime are required when isAvailable is true' },
  );

export const setAvailabilitySchema = z.object({
  params: z.object({
    id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid staff member ID'),
  }),
  body: z.object({
    timezone: z.string().min(1, 'Timezone is required'),
    weeklySchedule: z.array(weeklySlotSchema).max(14, 'Maximum 14 weekly slots (2 per day)'),
    exceptions: z.array(exceptionSchema).max(365, 'Maximum 365 exceptions').optional().default([]),
  }),
});

export type SetAvailabilityDTO = z.infer<typeof setAvailabilitySchema>['body'];
