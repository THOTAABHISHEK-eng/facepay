// In-memory fixed-window rate limiter for sensitive API routes.
// Limitation: state is per server instance/process. In a multi-instance or
// serverless deployment, use a shared store (e.g. Redis/Upstash) for global
// limits. This still slows bursts against a single instance.

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

type Bucket = { count: number; resetAt: number };

export class RateLimiter {
  maxEntries: number;
  buckets: Map<string, Bucket>;

  constructor(maxEntries = 10000) {
    this.maxEntries = maxEntries;
    this.buckets = new Map();
  }

  prune(now: number): void {
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) this.buckets.delete(key);
    }
  }

  check(key: string, limit: number, windowMs: number, now: number = Date.now()): RateLimitResult {
    if (!this.buckets.has(key) && this.buckets.size >= this.maxEntries) {
      this.prune(now);
      if (this.buckets.size >= this.maxEntries) this.buckets.clear();
    }

    let bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      this.buckets.set(key, bucket);
    }

    if (bucket.count >= limit) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
      };
    }

    bucket.count += 1;
    return { allowed: true, remaining: Math.max(0, limit - bucket.count), retryAfterSeconds: 0 };
  }

  reset(): void {
    this.buckets.clear();
  }
}

export const rateLimiter = new RateLimiter();

export function resetAllRateLimits(): void {
  rateLimiter.reset();
}
