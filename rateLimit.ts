import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../types';
import { rateLimiter } from '../ratelimit/tokenBucket';
import { rateLimitedRequests } from '../utils/metrics';
import { logger } from '../utils/logger';

export async function rateLimitMiddleware(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const tenant = req.tenant;
  if (!tenant) return next(); // tenant middleware should have rejected already

  const result = await rateLimiter.consume(
    tenant.id,
    tenant.rateLimitRpm,
    tenant.rateLimitBurst,
  );

  // Always set rate-limit headers (useful for clients to back off)
  res.setHeader('X-RateLimit-Limit',     tenant.rateLimitRpm);
  res.setHeader('X-RateLimit-Remaining', result.remaining);
  res.setHeader('X-RateLimit-Reset',     Math.floor(result.resetAt / 1000));
  res.setHeader('X-RateLimit-Policy',    `${tenant.rateLimitRpm};w=60`);

  if (!result.allowed) {
    rateLimitedRequests.inc({ tenant_id: tenant.id, plan: tenant.plan });
    logger.warn('Rate limit exceeded', {
      tenantId: tenant.id,
      plan: tenant.plan,
      retryAfter: result.retryAfter,
    });

    if (result.retryAfter) {
      res.setHeader('Retry-After', result.retryAfter);
    }

    res.status(429).json({
      success: false,
      error: {
        code:       'RATE_LIMIT_EXCEEDED',
        message:    'Too many requests. Please retry after the reset window.',
        retryAfter: result.retryAfter,
        resetAt:    new Date(result.resetAt).toISOString(),
      },
      meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
    });
    return;
  }

  next();
}
