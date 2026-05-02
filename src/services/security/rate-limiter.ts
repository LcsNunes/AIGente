export interface RateLimitDecision {
  allowed: boolean;
  retryAfterMs: number;
  remaining: number;
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();

  constructor(
    private readonly windowMs: number,
    private readonly maxRequests: number
  ) {}

  consume(key: string, now = Date.now()): RateLimitDecision {
    if (this.windowMs <= 0 || this.maxRequests <= 0) {
      return {
        allowed: true,
        retryAfterMs: 0,
        remaining: Number.MAX_SAFE_INTEGER
      };
    }

    const retained = (this.buckets.get(key) ?? []).filter(
      (timestamp) => now - timestamp < this.windowMs
    );

    if (retained.length >= this.maxRequests) {
      const oldestTimestamp = retained[0] ?? now;
      this.buckets.set(key, retained);

      return {
        allowed: false,
        retryAfterMs: Math.max(this.windowMs - (now - oldestTimestamp), 1),
        remaining: 0
      };
    }

    retained.push(now);
    this.buckets.set(key, retained);

    return {
      allowed: true,
      retryAfterMs: 0,
      remaining: Math.max(this.maxRequests - retained.length, 0)
    };
  }
}
