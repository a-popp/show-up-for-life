import { z } from 'zod';
import { getCurrentPrivacyNotice } from '@/server/privacy/notices';

export const DISPLAY_NAME_MIN_LENGTH = 1;
export const DISPLAY_NAME_MAX_LENGTH = 80;
export const PASSWORD_MIN_LENGTH = 12;

export const displayNameSchema = z
  .string()
  .trim()
  .min(DISPLAY_NAME_MIN_LENGTH, 'Please enter a display name.')
  .max(
    DISPLAY_NAME_MAX_LENGTH,
    `Display names can be at most ${DISPLAY_NAME_MAX_LENGTH} characters.`,
  );

export const passwordSchema = z
  .string()
  .min(
    PASSWORD_MIN_LENGTH,
    `Passwords must be at least ${PASSWORD_MIN_LENGTH} characters long.`,
  )
  .max(128, 'Passwords can be at most 128 characters.');

const IANA_TIMEZONES: ReadonlySet<string> = new Set(
  Intl.supportedValuesOf('timeZone'),
);

export const timeZoneSchema = z
  .string()
  .refine((value) => IANA_TIMEZONES.has(value), {
    message: 'Please choose a valid time zone.',
  });

export function isValidTimeZone(value: string): boolean {
  return IANA_TIMEZONES.has(value);
}

export function listTimeZones(): string[] {
  return Intl.supportedValuesOf('timeZone');
}

export const AGE_ATTESTATION_VERSION = '18-plus-v1';
// Always reflects the latest published notice; superseded versions remain
// readable in src/server/privacy/notices/.
export const PRIVACY_NOTICE_VERSION = getCurrentPrivacyNotice().version;

const emailField = z.email('Please enter a valid email address.');

const ageAttestedField = z.literal(true, {
  error: 'You must confirm that you are 18 or older to create an account.',
});

const privacyNoticeAcknowledgedField = z.literal(true, {
  error: 'Please confirm you have read the privacy notice.',
});

const pw = passwordSchema;

export const signUpSchema = z.object({
  displayName: displayNameSchema,
  ageAttested: ageAttestedField,
  privacyNoticeAcknowledged: privacyNoticeAcknowledgedField,
  email: emailField,
  password: pw,
});

export type SignUpInput = z.infer<typeof signUpSchema>;

export const profileUpdateSchema = z.object({
  displayName: displayNameSchema,
  timeZone: timeZoneSchema,
});
