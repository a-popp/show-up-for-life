import { afterEach, describe, expect, it, vi } from 'vitest';
import { isDevMailboxAvailable } from '@/server/email/dev-mailbox';

describe('dev mailbox availability', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('is available outside production', () => {
    vi.stubEnv('APP_ENV', 'development');
    vi.stubEnv('NODE_ENV', 'development');
    expect(isDevMailboxAvailable()).toBe(true);
  });

  it('is unavailable in production', () => {
    vi.stubEnv('APP_ENV', 'production');
    expect(isDevMailboxAvailable()).toBe(false);
  });

  it('is available in the test environment even for production builds', () => {
    vi.stubEnv('APP_ENV', 'test');
    vi.stubEnv('NODE_ENV', 'production');
    expect(isDevMailboxAvailable()).toBe(true);
  });

  it('stays hidden in production builds without an explicit test environment', () => {
    vi.stubEnv('APP_ENV', 'development');
    vi.stubEnv('NODE_ENV', 'production');
    expect(isDevMailboxAvailable()).toBe(false);
  });
});
