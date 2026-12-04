import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getProductConfig,
  isSpontaneousAvailabilityDurationAllowed,
  isSpontaneousResponseWindowAllowed,
} from '@/server/config/product';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('product configuration', () => {
  it('uses the approved spontaneous-event and threshold defaults', () => {
    expect(getProductConfig()).toEqual({
      spontaneousEvents: {
        responseWindow: {
          defaultMinutes: 30,
          minMinutes: 10,
          maxMinutes: 120,
        },
        availability: {
          defaultMinutes: 120,
          maxMinutes: 720,
        },
      },
      thresholds: {
        minimumLeadTimeHours: 24,
      },
      rateLimits: {
        friendRequestsPerDay: 30,
        eventCreationsPerDay: 10,
        eventInvitationsPerDay: 100,
        eventJoinRequestsPerDay: 20,
        friendCodeGenerationsPerDay: 10,
        friendCodeRedemptionsPerHour: 10,
        groupCreationsPerDay: 5,
        groupInvitationsPerDay: 50,
        joinRequestsPerDay: 20,
      },
    });
  });

  it('treats blank optional overrides as unset', () => {
    vi.stubEnv('PRODUCT_SPONTANEOUS_RESPONSE_DEFAULT_MINUTES', '');
    vi.stubEnv('PRODUCT_THRESHOLD_LEAD_TIME_HOURS', '');

    const config = getProductConfig();

    expect(config.spontaneousEvents.responseWindow.defaultMinutes).toBe(30);
    expect(config.thresholds.minimumLeadTimeHours).toBe(24);
  });

  it('accepts environment overrides within the approved constraints', () => {
    vi.stubEnv('PRODUCT_SPONTANEOUS_RESPONSE_DEFAULT_MINUTES', '45');
    vi.stubEnv('PRODUCT_SPONTANEOUS_RESPONSE_MIN_MINUTES', '15');
    vi.stubEnv('PRODUCT_SPONTANEOUS_RESPONSE_MAX_MINUTES', '90');
    vi.stubEnv('PRODUCT_SPONTANEOUS_AVAILABILITY_DEFAULT_MINUTES', '180');
    vi.stubEnv('PRODUCT_SPONTANEOUS_AVAILABILITY_MAX_MINUTES', '480');
    vi.stubEnv('PRODUCT_THRESHOLD_LEAD_TIME_HOURS', '12');

    expect(getProductConfig()).toEqual({
      spontaneousEvents: {
        responseWindow: {
          defaultMinutes: 45,
          minMinutes: 15,
          maxMinutes: 90,
        },
        availability: {
          defaultMinutes: 180,
          maxMinutes: 480,
        },
      },
      thresholds: {
        minimumLeadTimeHours: 12,
      },
      rateLimits: {
        friendRequestsPerDay: 30,
        eventCreationsPerDay: 10,
        eventInvitationsPerDay: 100,
        eventJoinRequestsPerDay: 20,
        friendCodeGenerationsPerDay: 10,
        friendCodeRedemptionsPerHour: 10,
        groupCreationsPerDay: 5,
        groupInvitationsPerDay: 50,
        joinRequestsPerDay: 20,
      },
    });
  });

  it('rejects a response default outside the configured range', () => {
    vi.stubEnv('PRODUCT_SPONTANEOUS_RESPONSE_DEFAULT_MINUTES', '5');
    vi.stubEnv('PRODUCT_SPONTANEOUS_RESPONSE_MIN_MINUTES', '10');

    expect(() => getProductConfig()).toThrow();
  });

  it('rejects a response range whose minimum exceeds its maximum', () => {
    vi.stubEnv('PRODUCT_SPONTANEOUS_RESPONSE_MIN_MINUTES', '90');
    vi.stubEnv('PRODUCT_SPONTANEOUS_RESPONSE_MAX_MINUTES', '60');

    expect(() => getProductConfig()).toThrow();
  });

  it('rejects availability defaults above the configured maximum', () => {
    vi.stubEnv('PRODUCT_SPONTANEOUS_AVAILABILITY_DEFAULT_MINUTES', '721');
    vi.stubEnv('PRODUCT_SPONTANEOUS_AVAILABILITY_MAX_MINUTES', '720');

    expect(() => getProductConfig()).toThrow();
  });

  it.each(['not-a-number', '1.5', '-1', '0'])(
    'rejects invalid threshold lead time value %s',
    (value) => {
      vi.stubEnv('PRODUCT_THRESHOLD_LEAD_TIME_HOURS', value);

      expect(() => getProductConfig()).toThrow();
    },
  );

  it('uses configured constraints when validating response windows', () => {
    vi.stubEnv('PRODUCT_SPONTANEOUS_RESPONSE_MIN_MINUTES', '20');
    vi.stubEnv('PRODUCT_SPONTANEOUS_RESPONSE_MAX_MINUTES', '60');

    expect(isSpontaneousResponseWindowAllowed(19)).toBe(false);
    expect(isSpontaneousResponseWindowAllowed(20)).toBe(true);
    expect(isSpontaneousResponseWindowAllowed(60)).toBe(true);
    expect(isSpontaneousResponseWindowAllowed(61)).toBe(false);
  });

  it('validates host-selected spontaneous response windows', () => {
    expect(isSpontaneousResponseWindowAllowed(30)).toBe(true);
    expect(isSpontaneousResponseWindowAllowed(10)).toBe(true);
    expect(isSpontaneousResponseWindowAllowed(120)).toBe(true);
    expect(isSpontaneousResponseWindowAllowed(9)).toBe(false);
    expect(isSpontaneousResponseWindowAllowed(121)).toBe(false);
    expect(isSpontaneousResponseWindowAllowed(30.5)).toBe(false);
  });

  it('validates user-selected spontaneous availability durations', () => {
    expect(isSpontaneousAvailabilityDurationAllowed(1)).toBe(true);
    expect(isSpontaneousAvailabilityDurationAllowed(720)).toBe(true);
    expect(isSpontaneousAvailabilityDurationAllowed(721)).toBe(false);
    expect(isSpontaneousAvailabilityDurationAllowed(0)).toBe(false);
    expect(isSpontaneousAvailabilityDurationAllowed(120.5)).toBe(false);
  });
});
