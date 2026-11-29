import { afterEach, describe, expect, it } from 'vitest';
import { checkRateLimit, resetRateLimits } from '@/server/security/rate-limit';

describe('rate limiter', () => {
  afterEach(() => {
    resetRateLimits();
  });

  it('allows requests under the limit', () => {
    for (let index = 0; index < 4; index += 1) {
      expect(checkRateLimit('key-a', 5, 1000).allowed).toBe(true);
    }
  });

  it('blocks requests over the limit with a retry delay', () => {
    for (let index = 0; index < 5; index += 1) {
      checkRateLimit('key-b', 5, 10_000);
    }
    const result = checkRateLimit('key-b', 5, 10_000);
    expect(result.allowed).toBe(false);
    if (!result.allowed) {
      expect(result.retryAfterSeconds).toBeGreaterThan(0);
    }
  });

  it('tracks keys independently', () => {
    for (let index = 0; index < 5; index += 1) {
      checkRateLimit('key-c', 5, 10_000);
    }
    expect(checkRateLimit('key-d', 5, 10_000).allowed).toBe(true);
  });
});
