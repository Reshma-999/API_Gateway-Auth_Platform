/**
 * gateway/src/middleware/auth.ts
 * ───────────────────────────────
 * Authentication + authorization middleware chain.
 *
 * Order:
 *  1. tenantMiddleware  — resolve tenant from X-API-Key header
 *  2. authMiddleware    — verify Bearer JWT (with Redis cache)
 *  3. requireScopes     — check token scopes against service requirements
 *  4. serviceAccess     — check tenant plan allows this service
 */

import { Request, Response, NextFunction } from 'express';
import { AuthenticatedRequest, Tenant, JWTPayload } from '../types';
import { verifyToken, AuthenticationError, AuthorizationError } from '../auth/jwt';
import { getTenantByApiKey } from '../auth/tenants';
import { logger } from '../utils/logger';

// ── Tenant resolution ─────────────────────────────────────────────────────────

export async function tenantMiddleware(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const apiKey = req.headers['x-api-key'] as string | undefined;

  if (!apiKey) {
    res.status(401).json({
      success: false,
      error: { code: 'MISSING_API_KEY', message: 'X-API-Key header is required' },
    });
    return;
  }

  try {
    const tenant = await getTenantByApiKey(apiKey);
    if (!tenant) {
      res.status(401).json({
        success: false,
        error: { code: 'INVALID_API_KEY', message: 'Invalid or inactive API key' },
      });
      return;
    }
    req.tenant = tenant;
    next();
  } catch (err) {
    next(err);
  }
}

// ── JWT authentication ────────────────────────────────────────────────────────

export async function authMiddleware(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({
      success: false,
      error: {
        code:    'MISSING_TOKEN',
        message: 'Authorization: Bearer <token> header is required',
        requestId: req.requestId,
      },
    });
    return;
  }

  const token = authHeader.slice(7);

  try {
    const payload = await verifyToken(token);

    // Ensure token belongs to the request's tenant
    if (req.tenant && payload.tid !== req.tenant.id) {
      res.status(403).json({
        success: false,
        error: { code: 'TENANT_MISMATCH', message: 'Token does not belong to this tenant' },
      });
      return;
    }

    req.user = payload;
    next();
  } catch (err) {
    if (err instanceof AuthenticationError) {
      res.status(401).json({
        success: false,
        error: { code: 'INVALID_TOKEN', message: err.message, requestId: req.requestId },
      });
      return;
    }
    next(err);
  }
}

// ── Optional auth (public routes still get user if token present) ─────────────

export async function optionalAuthMiddleware(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return next();
  }
  const token = authHeader.slice(7);
  try {
    req.user = await verifyToken(token);
  } catch {
    // silently ignore
  }
  next();
}

// ── Scope enforcement ─────────────────────────────────────────────────────────

export function requireScopes(...requiredScopes: string[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const user = req.user;
    if (!user) {
      res.status(401).json({
        success: false,
        error: { code: 'UNAUTHENTICATED', message: 'Authentication required' },
      });
      return;
    }
    const hasAllScopes = requiredScopes.every((s) => user.scopes.includes(s));
    if (!hasAllScopes) {
      res.status(403).json({
        success: false,
        error: {
          code:     'INSUFFICIENT_SCOPES',
          message:  `Required scopes: ${requiredScopes.join(', ')}`,
          provided: user.scopes,
        },
      });
      return;
    }
    next();
  };
}

// ── Role enforcement ──────────────────────────────────────────────────────────

export function requireRoles(...requiredRoles: string[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const user = req.user;
    if (!user) {
      res.status(401).json({ success: false, error: { code: 'UNAUTHENTICATED' } });
      return;
    }
    const hasRole = requiredRoles.some((r) => user.roles.includes(r));
    if (!hasRole) {
      res.status(403).json({
        success: false,
        error: {
          code:    'INSUFFICIENT_ROLE',
          message: `Required role: one of [${requiredRoles.join(', ')}]`,
        },
      });
      return;
    }
    next();
  };
}

// ── Service access check ──────────────────────────────────────────────────────

export function requireServiceAccess(serviceId: string) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const tenant = req.tenant;
    if (!tenant) {
      res.status(401).json({ success: false, error: { code: 'NO_TENANT' } });
      return;
    }
    if (!tenant.enabledServices.includes(serviceId)) {
      res.status(403).json({
        success: false,
        error: {
          code:    'SERVICE_NOT_ENABLED',
          message: `Service '${serviceId}' is not enabled for your tenant plan (${tenant.plan})`,
        },
      });
      return;
    }
    next();
  };
}
