export interface RateDecision {
  allowed: boolean;
  /** Whole tokens left after this call. */
  remaining: number;
  /** How long until one token is available again (0 when allowed). */
  retryAfterMs: number;
}

/**
 * Classic token bucket: holds up to `capacity` tokens and refills continuously
 * at `refillPerMs`. Bursts up to `capacity` are allowed, the sustained rate is
 * bounded by the refill rate. O(1) time and memory, no timers.
 */
export class TokenBucket {
  private tokens: number;
  private updatedAt: number;

  constructor(
    private readonly capacity: number,
    private readonly refillPerMs: number,
    now: number = Date.now(),
  ) {
    this.tokens = capacity;
    this.updatedAt = now;
  }

  take(now: number = Date.now()): RateDecision {
    this.refill(now);
    if (this.tokens >= 1) {
      this.tokens -= 1;
      return { allowed: true, remaining: Math.floor(this.tokens), retryAfterMs: 0 };
    }
    const retryAfterMs = this.refillPerMs > 0 ? Math.ceil((1 - this.tokens) / this.refillPerMs) : Number.MAX_SAFE_INTEGER;
    return { allowed: false, remaining: 0, retryAfterMs };
  }

  isFull(now: number = Date.now()): boolean {
    this.refill(now);
    return this.tokens >= this.capacity;
  }

  private refill(now: number): void {
    const elapsed = now - this.updatedAt;
    if (elapsed <= 0) return;
    this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.refillPerMs);
    this.updatedAt = now;
  }
}

/**
 * One token bucket per key (for example per client IP).
 * `limit` events are allowed per `windowMs`, with bursts up to `limit`.
 * Idle keys are dropped by `sweep()` so memory stays proportional to the
 * number of recently active keys.
 */
export class KeyedRateLimiter {
  private readonly buckets = new Map<string, TokenBucket>();
  private readonly refillPerMs: number;

  constructor(
    readonly limit: number,
    readonly windowMs: number,
    private readonly maxKeys: number = 100_000,
  ) {
    this.refillPerMs = limit / windowMs;
  }

  take(key: string, now: number = Date.now()): RateDecision {
    let bucket = this.buckets.get(key);
    if (!bucket) {
      if (this.buckets.size >= this.maxKeys) this.sweep(now);
      bucket = new TokenBucket(this.limit, this.refillPerMs, now);
      this.buckets.set(key, bucket);
    }
    return bucket.take(now);
  }

  /** Removes buckets that have fully refilled, i.e. keys that have been idle. */
  sweep(now: number = Date.now()): void {
    for (const [key, bucket] of this.buckets) {
      if (bucket.isFull(now)) this.buckets.delete(key);
    }
  }

  get size(): number {
    return this.buckets.size;
  }
}
