/**
 * gateway/src/middleware/requestId.ts + cors.ts + errorHandler.ts
 * Combined file for brevity — these are all small middleware.
 */

import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import cors from 'cors';
import { AuthenticatedRequest } from '../types';
import { logger } from '../utils/logger';
import { env } from '../config';
import { AuthenticationError, AuthorizationError } from '../auth/jwt';
import { CircuitOpenError } from '../circuitbreaker/breaker';

// ── Request ID ────────────────────────────────────────────────────────────────

export function requestIdMiddleware(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const id = (req.headers['x-request-id'] as string) || uuidv4();
  req.requestId = id;
  req.startTime = Date.now();
  res.setHeader('X-Request-Id', id);
  next();
}

// ── CORS (per-tenant allowed origins) ─────────────────────────────────────────

export function dynamicCors(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const tenant = req.tenant;
  const origin = req.headers.origin as string | undefined;

  const allowedOrigins = tenant?.allowedOrigins ?? env.ALLOWED_ORIGINS.split(',');
  const isWildcard = allowedOrigins.includes('*');
  const originAllowed = isWildcard || (origin != null && allowedOrigins.includes(origin));

  if (originAllowed || !origin) {
    res.setHeader('Access-Control-Allow-Origin', isWildcard ? '*' : (origin ?? '*'));
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-API-Key,X-Request-Id');
    res.setHeader('Access-Control-Expose-Headers', 'X-Request-Id,X-RateLimit-Limit,X-RateLimit-Remaining,X-RateLimit-Reset');
    res.setHeader('Access-Control-Max-Age', '86400');
  }

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  next();
}

// ── Timing header ─────────────────────────────────────────────────────────────

export function timingMiddleware(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  res.on('finish', () => {
    if (req.startTime) {
      const ms = Date.now() - req.startTime;
      res.setHeader('X-Response-Time', `${ms}ms`);
    }
  });
  next();
}

// ── Global error handler ──────────────────────────────────────────────────────

export function errorHandler(
  err: Error,
  req: AuthenticatedRequest,
  res: Response,
  _next: NextFunction,
): void {
  const requestId = req.requestId ?? 'unknown';

  logger.error('Unhandled error', {
    requestId,
    name:    err.name,
    message: err.message,
    stack:   env.NODE_ENV !== 'production' ? err.stack : undefined,
  });

  if (err instanceof AuthenticationError) {
    res.status(401).json({
      success: false,
      error: { code: 'AUTHENTICATION_FAILED', message: err.message, requestId },
    });
    return;
  }

  if (err instanceof AuthorizationError) {
    res.status(403).json({
      success: false,
      error: { code: 'AUTHORIZATION_FAILED', message: err.message, requestId },
    });
    return;
  }

  if (err instanceof CircuitOpenError) {
    res.status(503).json({
      success: false,
      error: {
        code:      'SERVICE_UNAVAILABLE',
        message:   `Service temporarily unavailable. Please retry shortly.`,
        service:   err.serviceId,
        requestId,
      },
    });
    return;
  }

  // Generic 500
  res.status(500).json({
    success: false,
    error: {
      code:      'INTERNAL_ERROR',
      message:   env.NODE_ENV === 'production' ? 'An internal error occurred' : err.message,
      requestId,
    },
  });
}

// ── 404 handler ───────────────────────────────────────────────────────────────

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    error: {
      code:    'NOT_FOUND',
      message: `Route ${req.method} ${req.path} not found`,
    },
  });
}
