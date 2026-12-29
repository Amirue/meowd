import { describe, expect, it } from 'vitest';
import { SlidingWindowLimiter } from '../server/rateLimit.ts';

describe('SlidingWindowLimiter', () => {
  it('allows up to the limit then rejects with a retry-after hint', () => {
    let clock = 10_000;
    const limiter = new SlidingWindowLimiter({ limit: 2, windowMs: 1000 }, () => clock);

    expect(limiter.check('ip-1').allowed).toBe(true);
    clock += 100;
    expect(limiter.check('ip-1').allowed).toBe(true);
    clock += 100;

    const blocked = limiter.check('ip-1');
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(1);

    // A different key is unaffected.
    expect(limiter.check('ip-2').allowed).toBe(true);
  });

  it('lets requests through again after the window slides', () => {
    let clock = 0;
    const limiter = new SlidingWindowLimiter({ limit: 1, windowMs: 1000 }, () => clock);

    expect(limiter.check('ip').allowed).toBe(true);
    expect(limiter.check('ip').allowed).toBe(false);
    clock = 1001;
    expect(limiter.check('ip').allowed).toBe(true);
  });
});
