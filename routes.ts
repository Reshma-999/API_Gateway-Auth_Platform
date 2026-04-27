/**
 * gateway/src/router/routes.ts
 * ─────────────────────────────
 * Gateway route definitions.
 *
 * Public routes:  /auth/*,  /health, /metrics
 * Protected routes: /api/* (require tenant + JWT + rate limit)
 */

import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import {
  tenantMiddleware,
  authMiddleware,
  optionalAuthMiddleware,
  requireScopes,
  requireServiceAccess,
} from '../middleware/auth';
import { rateLimitMiddleware }  from '../middleware/rateLimit';
import { proxyHandler }         from '../proxy/proxy';
import { AuthenticatedRequest } from '../types';
import { registry }             from '../utils/metrics';
import { getAllBreakerStats }    from '../circuitbreaker/breaker';
import { SERVICE_REGISTRY }     from '../config';
import {
  issueAccessToken,
  issueRefreshToken,
  validateRefreshToken,
  revokeToken,
  revokeRefreshToken,
} from '../auth/jwt';
import { listTenants, createTenant } from '../auth/tenants';

export const router = Router();

// ── Health ────────────────────────────────────────────────────────────────────

router.get('/health', (_req: Request, res: Response) => {
  res.json({
    status:    'ok',
    version:   process.env.npm_package_version ?? '1.0.0',
    uptime:    process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

router.get('/health/deep', async (_req: Request, res: Response) => {
  const { getRedisClient } = await import('../utils/redis');
  let redisOk = false;
  try {
    await getRedisClient().ping();
    redisOk = true;
  } catch {}

  const serviceHealth = await Promise.all(
    SERVICE_REGISTRY.map(async (s) => {
      try {
        const { default: axios } = await import('axios');
        const r = await axios.get(`${s.upstream}${s.healthPath}`, { timeout: 2000 });
        return { id: s.id, status: r.status < 400 ? 'ok' : 'degraded' };
      } catch {
        return { id: s.id, status: 'unreachable' };
      }
    }),
  );

  res.json({
    status:   redisOk ? 'ok' : 'degraded',
    redis:    redisOk ? 'ok' : 'error',
    services: serviceHealth,
  });
});

// ── Metrics ───────────────────────────────────────────────────────────────────

router.get('/metrics', async (_req: Request, res: Response) => {
  res.set('Content-Type', registry.contentType);
  res.end(await registry.metrics());
});

// ── Auth: issue tokens ────────────────────────────────────────────────────────

router.post('/auth/token', tenantMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  // Demo: accept username/password, issue JWT
  // In production: validate against user service
  const { userId, email, roles = ['user'], scopes = ['users:read', 'orders:read', 'products:read'] } = req.body as {
    userId?: string;
    email?: string;
    roles?: string[];
    scopes?: string[];
  };

  if (!userId) {
    res.status(400).json({ success: false, error: { code: 'MISSING_USER_ID' } });
    return;
  }

  const tid = req.tenant!.id;
  const accessToken  = issueAccessToken(userId, tid, roles, scopes, email);
  const refreshToken = await issueRefreshToken(userId, tid);

  res.json({
    success: true,
    data: {
      access_token:  accessToken,
      refresh_token: refreshToken,
      token_type:    'Bearer',
      expires_in:    15 * 60,
      scope:         scopes.join(' '),
    },
  });
});

router.post('/auth/refresh', tenantMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  const { refresh_token } = req.body as { refresh_token?: string };
  if (!refresh_token) {
    res.status(400).json({ success: false, error: { code: 'MISSING_REFRESH_TOKEN' } });
    return;
  }
  try {
    const payload = await validateRefreshToken(refresh_token);
    const newAccess  = issueAccessToken(payload.sub, payload.tid, payload.roles ?? ['user'], payload.scopes ?? []);
    const newRefresh = await issueRefreshToken(payload.sub, payload.tid);
    await revokeRefreshToken(payload.jti); // rotate: revoke old refresh token

    res.json({
      success: true,
      data: {
        access_token:  newAccess,
        refresh_token: newRefresh,
        token_type:    'Bearer',
        expires_in:    15 * 60,
      },
    });
  } catch (err) {
    res.status(401).json({ success: false, error: { code: 'INVALID_REFRESH_TOKEN' } });
  }
});

router.post('/auth/revoke', tenantMiddleware, authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  await revokeToken(user.jti, user.exp);
  res.json({ success: true, data: { message: 'Token revoked' } });
});

// ── Admin: tenant management ──────────────────────────────────────────────────

router.get(
  '/admin/tenants',
  tenantMiddleware,
  authMiddleware,
  requireScopes('admin:read'),
  (_req: Request, res: Response) => {
    res.json({ success: true, data: listTenants() });
  },
);

router.post(
  '/admin/tenants',
  tenantMiddleware,
  authMiddleware,
  requireScopes('admin:write'),
  (req: AuthenticatedRequest, res: Response) => {
    const { name, plan } = req.body as { name?: string; plan?: 'free' | 'pro' | 'enterprise' };
    if (!name || !plan) {
      res.status(400).json({ success: false, error: { code: 'MISSING_FIELDS' } });
      return;
    }
    const tenant = createTenant({ name, plan });
    res.status(201).json({ success: true, data: tenant });
  },
);

// ── Admin: circuit breaker stats ──────────────────────────────────────────────

router.get(
  '/admin/circuit-breakers',
  tenantMiddleware,
  authMiddleware,
  (_req: Request, res: Response) => {
    res.json({ success: true, data: getAllBreakerStats() });
  },
);

// ── API routes: all proxied to downstream services ────────────────────────────
// Common middleware stack: tenant → rate limit → auth → proxy

const apiMiddleware = [
  tenantMiddleware,
  rateLimitMiddleware,
];

// Public services (no auth required)
router.all('/api/products*',  ...apiMiddleware, optionalAuthMiddleware, proxyHandler);
router.all('/api/search*',    ...apiMiddleware, optionalAuthMiddleware, proxyHandler);

// Authenticated services
router.all('/api/users*',         ...apiMiddleware, authMiddleware, requireServiceAccess('users'),         proxyHandler);
router.all('/api/orders*',        ...apiMiddleware, authMiddleware, requireServiceAccess('orders'),        proxyHandler);
router.all('/api/payments*',      ...apiMiddleware, authMiddleware, requireServiceAccess('payments'),      proxyHandler);
router.all('/api/notifications*', ...apiMiddleware, authMiddleware, requireServiceAccess('notifications'), proxyHandler);
router.all('/api/inventory*',     ...apiMiddleware, authMiddleware, requireServiceAccess('inventory'),     proxyHandler);
router.all('/api/analytics*',     ...apiMiddleware, authMiddleware, requireServiceAccess('analytics'),     proxyHandler);
