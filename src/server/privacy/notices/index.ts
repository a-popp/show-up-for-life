import { PrivacyNoticeV1Content } from './privacy-notice-v1';
import type { PrivacyNoticeEntry } from './types';

/**
 * Immutable registry of published privacy notice versions.
 *
 * Rules for maintainers:
 * - Never edit the content of a published version entry. If the notice
 *   changes, add a new version module and append it here.
 * - The last entry is the current version shown at /privacy and recorded
 *   in new consent records.
 * - Every version remains readable at /privacy/<version> so consent
 *   history always points to the exact text that was acknowledged.
 */
export const privacyNoticeVersions: PrivacyNoticeEntry[] = [
  {
    version: 'privacy-notice-v1',
    summary: 'Initial privacy notice for the identity and privacy baseline.',
    Content: PrivacyNoticeV1Content,
  },
];

export function getPrivacyNotice(
  version: string,
): PrivacyNoticeEntry | undefined {
  return privacyNoticeVersions.find((entry) => entry.version === version);
}

export function getCurrentPrivacyNotice(): PrivacyNoticeEntry {
  const current = privacyNoticeVersions[privacyNoticeVersions.length - 1];
  if (!current) {
    throw new Error('No privacy notice versions are registered.');
  }
  return current;
}
