import test from 'node:test';
import assert from 'node:assert/strict';
import { RateLimiter, rateLimiter, resetAllRateLimits } from '../../src/lib/rate-limit.ts';

test('allows up to the limit within a window then blocks with retryAfter', () => {
  const limiter = new RateLimiter();
  const start = 1_000_000;

  const first = limiter.check('k', 3, 10_000, start);
  assert.deepEqual(first, { allowed: true, remaining: 2, retryAfterSeconds: 0 });
  const second = limiter.check('k', 3, 10_000, start + 100);
  assert.deepEqual(second, { allowed: true, remaining: 1, retryAfterSeconds: 0 });
  const third = limiter.check('k', 3, 10_000, start + 200);
  assert.deepEqual(third, { allowed: true, remaining: 0, retryAfterSeconds: 0 });

  const blocked = limiter.check('k', 3, 10_000, start + 9_000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.equal(blocked.retryAfterSeconds, 1);

  const blockedEarly = limiter.check('k', 3, 10_000, start + 1_000);
  assert.equal(blockedEarly.allowed, false);
  assert.equal(blockedEarly.retryAfterSeconds, 9);

  // Window resets at resetAt.
  const afterReset = limiter.check('k', 3, 10_000, start + 10_000);
  assert.deepEqual(afterReset, { allowed: true, remaining: 2, retryAfterSeconds: 0 });
});

test('keys are isolated from each other', () => {
  const limiter = new RateLimiter();
  for (let i = 0; i < 5; i += 1) limiter.check('a', 5, 1000, 500);
  assert.equal(limiter.check('a', 5, 1000, 500).allowed, false);
  assert.equal(limiter.check('b', 5, 1000, 500).allowed, true);
});

test('retryAfterSeconds is at least 1 for a blocked bucket', () => {
  const limiter = new RateLimiter();
  limiter.check('k', 1, 1, 100);
  const blocked = limiter.check('k', 1, 1, 100);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterSeconds, 1);
});

test('reset clears all buckets and singleton reset works', () => {
  const limiter = new RateLimiter();
  limiter.check('k', 1, 60_000, 10);
  limiter.reset();
  assert.equal(limiter.check('k', 1, 60_000, 10).allowed, true);
  assert.equal(limiter.buckets.size, 1);

  rateLimiter.check('singleton', 1, 60_000, 10);
  resetAllRateLimits();
  assert.equal(rateLimiter.check('singleton', 1, 60_000, 10).allowed, true);
  resetAllRateLimits();
});

test('evicts expired buckets when maxEntries is reached', () => {
  const limiter = new RateLimiter(2);
  limiter.check('old1', 1, 1_000, 0);
  limiter.check('old2', 1, 1_000, 0);
  // At t=1000 both old buckets are stale and pruned before adding a new key.
  const result = limiter.check('new', 1, 5_000, 1_000);
  assert.equal(result.allowed, true);
  assert.equal(limiter.buckets.has('old1'), false);
  assert.equal(limiter.buckets.has('old2'), false);
  assert.equal(limiter.buckets.has('new'), true);
});
