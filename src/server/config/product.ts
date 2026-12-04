import { z } from 'zod';
import { loadLocalEnv } from '@/server/config/env';

function positiveIntegerEnv(defaultValue: number) {
  return z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.coerce.number().int().positive().default(defaultValue),
  );
}

const productConfigSchema = z
  .object({
    PRODUCT_SPONTANEOUS_RESPONSE_DEFAULT_MINUTES: positiveIntegerEnv(30),
    PRODUCT_SPONTANEOUS_RESPONSE_MIN_MINUTES: positiveIntegerEnv(10),
    PRODUCT_SPONTANEOUS_RESPONSE_MAX_MINUTES: positiveIntegerEnv(120),
    PRODUCT_SPONTANEOUS_AVAILABILITY_DEFAULT_MINUTES: positiveIntegerEnv(120),
    PRODUCT_SPONTANEOUS_AVAILABILITY_MAX_MINUTES: positiveIntegerEnv(720),
    PRODUCT_THRESHOLD_LEAD_TIME_HOURS: positiveIntegerEnv(24),
    PRODUCT_LIMIT_FRIEND_REQUESTS_PER_DAY: positiveIntegerEnv(30),
    PRODUCT_LIMIT_FRIEND_CODE_GENERATIONS_PER_DAY: positiveIntegerEnv(10),
    PRODUCT_LIMIT_FRIEND_CODE_REDEMPTIONS_PER_HOUR: positiveIntegerEnv(10),
    PRODUCT_LIMIT_GROUP_CREATIONS_PER_DAY: positiveIntegerEnv(5),
    PRODUCT_LIMIT_GROUP_INVITATIONS_PER_DAY: positiveIntegerEnv(50),
    PRODUCT_LIMIT_JOIN_REQUESTS_PER_DAY: positiveIntegerEnv(20),
    PRODUCT_LIMIT_EVENT_CREATIONS_PER_DAY: positiveIntegerEnv(10),
    PRODUCT_LIMIT_EVENT_INVITATIONS_PER_DAY: positiveIntegerEnv(100),
    PRODUCT_LIMIT_EVENT_JOIN_REQUESTS_PER_DAY: positiveIntegerEnv(20),
  })
  .superRefine((value, context) => {
    if (
      value.PRODUCT_SPONTANEOUS_RESPONSE_MIN_MINUTES >
      value.PRODUCT_SPONTANEOUS_RESPONSE_MAX_MINUTES
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Spontaneous response minimum must not exceed the maximum.',
        path: ['PRODUCT_SPONTANEOUS_RESPONSE_MIN_MINUTES'],
      });
    }

    if (
      value.PRODUCT_SPONTANEOUS_RESPONSE_DEFAULT_MINUTES <
        value.PRODUCT_SPONTANEOUS_RESPONSE_MIN_MINUTES ||
      value.PRODUCT_SPONTANEOUS_RESPONSE_DEFAULT_MINUTES >
        value.PRODUCT_SPONTANEOUS_RESPONSE_MAX_MINUTES
    ) {
      context.addIssue({
        code: 'custom',
        message:
          'Spontaneous response default must be within the configured range.',
        path: ['PRODUCT_SPONTANEOUS_RESPONSE_DEFAULT_MINUTES'],
      });
    }

    if (
      value.PRODUCT_SPONTANEOUS_AVAILABILITY_DEFAULT_MINUTES >
      value.PRODUCT_SPONTANEOUS_AVAILABILITY_MAX_MINUTES
    ) {
      context.addIssue({
        code: 'custom',
        message:
          'Spontaneous availability default must not exceed the maximum.',
        path: ['PRODUCT_SPONTANEOUS_AVAILABILITY_DEFAULT_MINUTES'],
      });
    }
  })
  .transform((value) => ({
    spontaneousEvents: {
      responseWindow: {
        defaultMinutes: value.PRODUCT_SPONTANEOUS_RESPONSE_DEFAULT_MINUTES,
        minMinutes: value.PRODUCT_SPONTANEOUS_RESPONSE_MIN_MINUTES,
        maxMinutes: value.PRODUCT_SPONTANEOUS_RESPONSE_MAX_MINUTES,
      },
      availability: {
        defaultMinutes: value.PRODUCT_SPONTANEOUS_AVAILABILITY_DEFAULT_MINUTES,
        maxMinutes: value.PRODUCT_SPONTANEOUS_AVAILABILITY_MAX_MINUTES,
      },
    },
    thresholds: {
      minimumLeadTimeHours: value.PRODUCT_THRESHOLD_LEAD_TIME_HOURS,
    },
    rateLimits: {
      friendRequestsPerDay: value.PRODUCT_LIMIT_FRIEND_REQUESTS_PER_DAY,
      friendCodeGenerationsPerDay:
        value.PRODUCT_LIMIT_FRIEND_CODE_GENERATIONS_PER_DAY,
      friendCodeRedemptionsPerHour:
        value.PRODUCT_LIMIT_FRIEND_CODE_REDEMPTIONS_PER_HOUR,
      groupCreationsPerDay: value.PRODUCT_LIMIT_GROUP_CREATIONS_PER_DAY,
      groupInvitationsPerDay: value.PRODUCT_LIMIT_GROUP_INVITATIONS_PER_DAY,
      joinRequestsPerDay: value.PRODUCT_LIMIT_JOIN_REQUESTS_PER_DAY,
      eventCreationsPerDay: value.PRODUCT_LIMIT_EVENT_CREATIONS_PER_DAY,
      eventInvitationsPerDay: value.PRODUCT_LIMIT_EVENT_INVITATIONS_PER_DAY,
      eventJoinRequestsPerDay: value.PRODUCT_LIMIT_EVENT_JOIN_REQUESTS_PER_DAY,
    },
  }));

export type ProductConfig = z.output<typeof productConfigSchema>;

export function getProductConfig(): ProductConfig {
  loadLocalEnv();
  return productConfigSchema.parse(process.env);
}

export function isSpontaneousResponseWindowAllowed(
  minutes: number,
  config = getProductConfig(),
): boolean {
  const { minMinutes, maxMinutes } = config.spontaneousEvents.responseWindow;
  return (
    Number.isInteger(minutes) && minutes >= minMinutes && minutes <= maxMinutes
  );
}

export function isSpontaneousAvailabilityDurationAllowed(
  minutes: number,
  config = getProductConfig(),
): boolean {
  return (
    Number.isInteger(minutes) &&
    minutes > 0 &&
    minutes <= config.spontaneousEvents.availability.maxMinutes
  );
}
