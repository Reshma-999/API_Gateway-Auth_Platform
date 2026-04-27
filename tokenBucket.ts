/**
 * gateway/src/ratelimit/tokenBucket.ts
 * ─────────────────────────────────────
 * Redis-backed token-bucket rate limiter.
 *
 * Token Bucket algorithm:
 *  - Bucket holds up to `burst` tokens
 *  - Tokens refill at `rpm / 60` tokens per second
 *  - Each request consumes 1 token
 *  - If bucket is empty → 429 Too Many Requests
 *
 * Implemented as a Lua script executed atomically in Redis,
 * so it works correctly across multiple gateway replicas.
 *
 * Key: gw:rl:{tenantId}
 */

import { getRedisClient } from '../utils/redis';
import { logger } from '../utils/logger';
import { RateLimitResult } from '../types';

// ── Lua script (atomic read-modify-write) ─────────────────────────────────────
// KEYS[1]: bucket key
// ARGV[1]: max_tokens (burst)
// ARGV[2]: refill_rate (tokens per second, float)
// ARGV[3]: now (Unix timestamp milliseconds)
// ARGV[4]: cost (tokens to consume, usually 1)
// ARGV[5]: ttl (seconds — expire key after inactivity)

const TOKEN_BUCKET_LUA = `
local key        = KEYS[1]
local max_tokens = tonumber(ARGV[1])
local rate       = tonumber(ARGV[2])
local now        = tonumber(ARGV[3])
local cost       = tonumber(ARGV[4])
local ttl        = tonumber(ARGV[5])

local bucket = redis.call('HMGET', key, 'tokens', 'last_refill')
local tokens     = tonumber(bucket[1])
local last_refill = tonumber(bucket[2])

if tokens == nil then
  -- First request: initialise with a full bucket minus this request
  tokens     = max_tokens - cost
  last_refill = now
else
  -- Refill tokens based on elapsed time
  local elapsed = math.max(0, (now - last_refill) / 1000)
  tokens = math.min(max_tokens, tokens + elapsed * rate)
  last_refill = now
  tokens = tokens - cost
end

local allowed  = tokens >= 0 and 1 or 0
local remaining = math.max(0, tokens)

-- Compute when bucket will have 1 token again
local retry_after = 0
if allowed == 0 then
  retry_after = math.ceil(cost / rate)
end

redis.call('HMSET', key,
  'tokens',      remaining,
  'last_refill', last_refill
)
redis.call('EXPIRE', key, ttl)

return {allowed, math.floor(remaining), retry_after}
`;

export class TokenBucketRateLimiter {
  private readonly luaScript: string;

  constructor() {
    this.luaScript = TOKEN_BUCKET_LUA;
  }

  async consume(
    tenantId: string,
    rpm: number,
    burst: number,
    cost = 1,
  ): Promise<RateLimitResult> {
    const redis = getRedisClient();
    const key = `rl:${tenantId}`;
    const ratePerSecond = rpm / 60;
    const now = Date.now();
    const ttlSeconds = Math.ceil(burst / ratePerSecond) + 60;
    const resetAt = now + Math.ceil((cost / ratePerSecond) * 1000);

    try {
      const result = await redis.eval(
        this.luaScript,
        1,
        key,
        String(burst),
        String(ratePerSecond),
        String(now),
        String(cost),
        String(ttlSeconds),
      ) as [number, number, number];

      const [allowed, remaining, retryAfterSeconds] = result;

      return {
        allowed:    allowed === 1,
        remaining,
        resetAt,
        retryAfter: retryAfterSeconds > 0 ? retryAfterSeconds : undefined,
      };
    } catch (err) {
      // Fail open: if Redis is down, allow the request
      logger.error('Rate limiter Redis error — failing open', { tenantId, error: err });
      return { allowed: true, remaining: 1, resetAt };
    }
  }

  async getState(tenantId: string): Promise<{ tokens: number; lastRefill: number } | null> {
    const redis = getRedisClient();
    const key = `rl:${tenantId}`;
    const data = await redis.hmget(key, 'tokens', 'last_refill');
    if (!data[0]) return null;
    return {
      tokens:     parseFloat(data[0]),
      lastRefill: parseFloat(data[1] ?? '0'),
    };
  }

  async reset(tenantId: string): Promise<void> {
    const redis = getRedisClient();
    await redis.del(`rl:${tenantId}`);
  }
}

export const rateLimiter = new TokenBucketRateLimiter();
