import { z } from 'zod';
import {
  EVENT_CATEGORIES,
  EVENT_VISIBILITY_LEVELS,
  VENUE_TYPES,
} from '@/server/db/schema/events';

export const EVENT_TITLE_MAX_LENGTH = 120;
export const EVENT_DESCRIPTION_MAX_LENGTH = 5000;
export const VENUE_DESCRIPTION_MAX_LENGTH = 500;
export const CANCEL_MESSAGE_MAX_LENGTH = 1000;
export const DEFAULT_CUTOFF_HOURS_BEFORE_START = 24;
/** Internal overlap heuristic only — never displayed as fact. */
export const ASSUMED_DURATION_HOURS = 3;

export const eventTitleSchema = z
  .string()
  .trim()
  .min(1, 'Please enter an event title.')
  .max(
    EVENT_TITLE_MAX_LENGTH,
    `Titles can be at most ${EVENT_TITLE_MAX_LENGTH} characters.`,
  );

export const eventDescriptionSchema = z
  .string()
  .trim()
  .max(
    EVENT_DESCRIPTION_MAX_LENGTH,
    `Descriptions can be at most ${EVENT_DESCRIPTION_MAX_LENGTH} characters.`,
  );

export const venueDescriptionSchema = z
  .string()
  .trim()
  .max(
    VENUE_DESCRIPTION_MAX_LENGTH,
    `Venue descriptions can be at most ${VENUE_DESCRIPTION_MAX_LENGTH} characters.`,
  );

export const cancelMessageSchema = z
  .string()
  .trim()
  .max(
    CANCEL_MESSAGE_MAX_LENGTH,
    `Messages can be at most ${CANCEL_MESSAGE_MAX_LENGTH} characters.`,
  );

export const eventCategorySchema = z.enum(EVENT_CATEGORIES);
export const venueTypeSchema = z.enum(VENUE_TYPES);
export const visibilityLevelSchema = z.enum(EVENT_VISIBILITY_LEVELS);
export const strangerJoinPolicySchema = z.enum([
  'direct_rsvp',
  'approval',
  'closed',
]);

export const timeZoneSchema = z
  .string()
  .trim()
  .min(1, 'Please choose a time zone.')
  .refine((value) => {
    try {
      Intl.DateTimeFormat(undefined, { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, 'Please choose a valid time zone.');

/** Client sends wall-clock ISO-ish datetimes; the event's zone interprets them. */
export const dateTimeSchema = z
  .string()
  .datetime({ offset: true })
  .or(z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/));

export const capacitySchema = z.coerce
  .number()
  .int()
  .min(1, 'Capacity must be at least 1.')
  .max(10000, 'Capacity must be at most 10,000.')
  .nullable()
  .optional();

export const createEventSchema = z.object({
  title: eventTitleSchema,
  description: eventDescriptionSchema.default(''),
  category: eventCategorySchema,
  venueType: venueTypeSchema,
  venueDescription: venueDescriptionSchema.default(''),
  startAt: dateTimeSchema,
  endAt: dateTimeSchema.nullable().optional(),
  timeZone: timeZoneSchema,
  cutoffAt: dateTimeSchema.nullable().optional(),
  capacity: capacitySchema,
  acceptsLateJoiners: z.boolean().default(false),
  visibilityLevel: visibilityLevelSchema,
  strangerJoinPolicy: strangerJoinPolicySchema.nullable().optional(),
  sponsoringGroupId: z.string().uuid().nullable().optional(),
  publishImmediately: z.boolean().default(true),
});

export const editEventSchema = z.object({
  title: eventTitleSchema.optional(),
  description: eventDescriptionSchema.optional(),
  category: eventCategorySchema.optional(),
  venueType: venueTypeSchema.optional(),
  venueDescription: venueDescriptionSchema.optional(),
  capacity: capacitySchema,
  acceptsLateJoiners: z.boolean().optional(),
  visibilityLevel: visibilityLevelSchema.optional(),
  strangerJoinPolicy: strangerJoinPolicySchema.nullable().optional(),
  cutoffAt: dateTimeSchema.nullable().optional(),
});

export const rescheduleEventSchema = z.object({
  startAt: dateTimeSchema,
  endAt: dateTimeSchema.nullable().optional(),
  timeZone: timeZoneSchema.optional(),
  cutoffAt: dateTimeSchema.nullable().optional(),
  message: cancelMessageSchema.optional(),
});

export const cancelEventSchema = z.object({
  message: cancelMessageSchema.optional(),
});

export const inviteUsersSchema = z.object({
  userIds: z.array(z.string().min(1)).max(100).optional(),
  groupIds: z.array(z.string().uuid()).max(20).optional(),
});

export const respondSchema = z.object({
  response: z.enum(['yes', 'no', 'undecided']),
});

export const designateCohostSchema = z.object({
  userId: z.string().min(1),
});

export const successorSchema = z.object({
  cohostId: z.string().min(1).nullable(),
});

export const joinRequestResolutionSchema = z.object({
  resolution: z.enum(['approved', 'denied']),
});
