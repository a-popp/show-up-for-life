import { describe, expect, it } from 'vitest';
import {
  getCurrentPrivacyNotice,
  getPrivacyNotice,
  privacyNoticeVersions,
} from '@/server/privacy/notices';
import { PRIVACY_NOTICE_VERSION } from '@/server/validation/account';

describe('privacy notice registry', () => {
  it('has at least one registered version', () => {
    expect(privacyNoticeVersions.length).toBeGreaterThan(0);
  });

  it('current version is the last registered entry', () => {
    const current = getCurrentPrivacyNotice();
    expect(current).toBe(
      privacyNoticeVersions[privacyNoticeVersions.length - 1],
    );
  });

  it('consent recording version matches the current notice version', () => {
    expect(PRIVACY_NOTICE_VERSION).toBe(getCurrentPrivacyNotice().version);
  });

  it('resolves registered versions and rejects unknown ones', () => {
    for (const entry of privacyNoticeVersions) {
      expect(getPrivacyNotice(entry.version)).toBe(entry);
    }
    expect(getPrivacyNotice('privacy-notice-does-not-exist')).toBeUndefined();
  });

  it('versions are unique', () => {
    const versions = privacyNoticeVersions.map((entry) => entry.version);
    expect(new Set(versions).size).toBe(versions.length);
  });
});
