import { describe, expect, it } from 'vitest';
import {
  isValidTimeZone,
  listTimeZones,
  profileUpdateSchema,
  signUpSchema,
} from '@/server/validation/account';

const validInput = {
  email: 'person@example.test',
  password: 'a long enough passphrase',
  displayName: 'Person',
  ageAttested: true as const,
  privacyNoticeAcknowledged: true as const,
};

describe('signUpSchema', () => {
  it('accepts valid sign-up input', () => {
    const result = signUpSchema.safeParse(validInput);
    expect(result.success).toBe(true);
  });

  it('rejects a password shorter than 12 characters', () => {
    const result = signUpSchema.safeParse({
      ...validInput,
      password: 'short',
    });
    expect(result.success).toBe(false);
  });

  it('rejects missing age attestation', () => {
    const result = signUpSchema.safeParse({
      ...validInput,
      ageAttested: false,
    });
    expect(result.success).toBe(false);
  });

  it('rejects missing privacy notice acknowledgment', () => {
    const result = signUpSchema.safeParse({
      ...validInput,
      privacyNoticeAcknowledged: false,
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid email addresses', () => {
    const result = signUpSchema.safeParse({
      ...validInput,
      email: 'not-an-email',
    });
    expect(result.success).toBe(false);
  });

  it('rejects display names over 80 characters', () => {
    const result = signUpSchema.safeParse({
      ...validInput,
      displayName: 'x'.repeat(81),
    });
    expect(result.success).toBe(false);
  });

  it('trims display names', () => {
    const result = signUpSchema.safeParse({
      ...validInput,
      displayName: '  Padded  ',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.displayName).toBe('Padded');
    }
  });
});

describe('time zone validation', () => {
  it('accepts IANA time zones', () => {
    expect(isValidTimeZone('America/Chicago')).toBe(true);
    expect(isValidTimeZone('Europe/London')).toBe(true);
  });

  it('rejects non-IANA values', () => {
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
    expect(isValidTimeZone('')).toBe(false);
  });

  it('lists time zones including common US zones', () => {
    const zones = listTimeZones();
    expect(zones).toContain('America/New_York');
    expect(zones).toContain('America/Los_Angeles');
  });

  it('profile update schema enforces valid zones', () => {
    expect(
      profileUpdateSchema.safeParse({
        displayName: 'A',
        timeZone: 'Not/AZone',
      }).success,
    ).toBe(false);
    expect(
      profileUpdateSchema.safeParse({
        displayName: 'A',
        timeZone: 'America/Denver',
      }).success,
    ).toBe(true);
  });
});
