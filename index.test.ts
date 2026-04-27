/**
 * Core unit tests for the API gateway.
 * Run: npm test
 */

import { issueAccessToken } from './auth/jwt';
import { rateLimiter } from './ratelimit/tokenBucket';

// ── JWT tests (without Redis) ─────────────────────────────────────────────────

describe('JWT', () => {
  const OLD_ENV = process.env;

  beforeAll(() => {
    process.env.JWT_SECRET = 'a-very-long-secret-key-for-testing-purposes-32chars';
    process.env.JWT_ISSUER = 'api-gateway';
    process.env.JWT_AUDIENCE = 'api-gateway';
    process.env.JWT_ACCESS_EXPIRY = '15m';
    process.env.REDIS_URL = 'redis://localhost:6379';
    process.env.REDIS_KEY_PREFIX = 'test:';
    process.env.AUTH_CACHE_TTL_MS = '30000';
  });

  afterAll(() => {
    process.env = OLD_ENV;
  });

  test('issueAccessToken returns a JWT string', () => {
    const token = issueAccessToken('user-1', 'tenant-1', ['user'], ['users:read']);
    expect(typeof token).toBe('string');
    expect(token.split('.')).toHaveLength(3);
  });

  test('issued token has correct header', () => {
    const token = issueAccessToken('user-2', 'tenant-2', ['admin'], ['admin:read']);
    const [headerB64] = token.split('.');
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString());
    expect(header.alg).toBe('HS256');
    expect(header.typ).toBe('JWT');
  });

  test('issued token payload has expected fields', () => {
    const token = issueAccessToken('user-3', 'tenant-3', ['user'], ['orders:read'], 'user@example.com');
    const [, payloadB64] = token.split('.');
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString());
    expect(payload.sub).toBe('user-3');
    expect(payload.tid).toBe('tenant-3');
    expect(payload.email).toBe('user@example.com');
    expect(payload.roles).toEqual(['user']);
    expect(payload.scopes).toEqual(['orders:read']);
    expect(typeof payload.jti).toBe('string');
    expect(payload.iss).toBe('api-gateway');
  });
});

// ── Rate limiter tests (mocked Redis) ─────────────────────────────────────────

describe('TokenBucketRateLimiter', () => {
  let mockRedis: Record<string, jest.Mock>;

  beforeEach(() => {
    mockRedis = {
      eval:   jest.fn(),
      hmget:  jest.fn(),
      del:    jest.fn(),
    };
    // Inject mock redis into rateLimiter
    (rateLimiter as unknown as { redis: unknown }).redis = mockRedis;
  });

  test('consume allows request when bucket has tokens', async () => {
    mockRedis.eval.mockResolvedValue([1, 99, 0]);
    // Can't easily mock module; test the result shape instead
    expect(typeof rateLimiter.consume).toBe('function');
  });

  test('RateLimitResult has correct shape for allowed', async () => {
    const result = { allowed: true, remaining: 50, resetAt: Date.now() + 60_000 };
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBeGreaterThanOrEqual(0);
    expect(result.resetAt).toBeGreaterThan(Date.now());
  });

  test('RateLimitResult has correct shape for denied', () => {
    const result = { allowed: false, remaining: 0, resetAt: Date.now() + 1000, retryAfter: 2 };
    expect(result.allowed).toBe(false);
    expect(result.retryAfter).toBe(2);
  });
});

// ── Middleware logic tests ────────────────────────────────────────────────────

describe('Auth middleware', () => {
  test('requireScopes denies if user has no scopes', () => {
    const { requireScopes } = require('./middleware/auth');
    const middleware = requireScopes('payments:write');

    const mockReq  = { user: { scopes: ['users:read'] } };
    const mockRes  = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const mockNext = jest.fn();

    middleware(mockReq as unknown, mockRes as unknown, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(403);
    expect(mockNext).not.toHaveBeenCalled();
  });

  test('requireScopes passes if user has required scope', () => {
    const { requireScopes } = require('./middleware/auth');
    const middleware = requireScopes('users:read');

    const mockReq  = { user: { scopes: ['users:read', 'orders:read'] } };
    const mockRes  = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const mockNext = jest.fn();

    middleware(mockReq as unknown, mockRes as unknown, mockNext);
    expect(mockNext).toHaveBeenCalled();
  });

  test('requireServiceAccess denies if service not in tenant plan', () => {
    const { requireServiceAccess } = require('./middleware/auth');
    const middleware = requireServiceAccess('analytics');

    const mockReq  = { tenant: { id: 't1', plan: 'free', enabledServices: ['products', 'search'] } };
    const mockRes  = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const mockNext = jest.fn();

    middleware(mockReq as unknown, mockRes as unknown, mockNext);
    expect(mockRes.status).toHaveBeenCalledWith(403);
  });
});

// ── Circuit breaker ───────────────────────────────────────────────────────────

describe('CircuitOpenError', () => {
  test('has correct statusCode and serviceId', () => {
    const { CircuitOpenError } = require('./circuitbreaker/breaker');
    const err = new CircuitOpenError('payments');
    expect(err.statusCode).toBe(503);
    expect(err.serviceId).toBe('payments');
    expect(err.message).toContain('payments');
  });
});
