export interface RateLimitRule {
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

/**
 * In-memory sliding-window limiter.
 *
 * Meowd runs as a single Node process for the MVP, so an in-memory limiter is
 * enough to stop one browser/script from hammering Cataas through our preview
 * endpoint. A multi-instance deployment would move this to Redis.
 */
export class SlidingWindowLimiter {
  readonly rule: RateLimitRule;
  private readonly now: () => number;
  private readonly hits = new Map<string, number[]>();
  private lastSweep = 0;

  constructor(rule: RateLimitRule, now: () => number = Date.now) {
    this.rule = rule;
    this.now = now;
  }

  check(key: string): RateLimitResult {
    const current = this.now();
    const cutoff = current - this.rule.windowMs;

    if (current - this.lastSweep > this.rule.windowMs) {
      this.sweep(cutoff);
      this.lastSweep = current;
    }

    const recent = (this.hits.get(key) ?? []).filter((stamp) => stamp > cutoff);

    if (recent.length >= this.rule.limit) {
      this.hits.set(key, recent);
      const oldest = recent[0] ?? current;
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((oldest + this.rule.windowMs - current) / 1000)),
      };
    }

    recent.push(current);
    this.hits.set(key, recent);
    return { allowed: true, retryAfterSeconds: 0 };
  }

  private sweep(cutoff: number): void {
    for (const [key, stamps] of this.hits) {
      const newest = stamps[stamps.length - 1] ?? 0;
      if (newest <= cutoff) this.hits.delete(key);
    }
  }
}
