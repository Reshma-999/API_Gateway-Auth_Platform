/**
 * gateway/src/proxy/proxy.ts
 * ───────────────────────────
 * Dynamic reverse proxy.
 *
 * For each incoming request:
 *  1. Resolve the target service from the URL prefix
 *  2. Check the circuit breaker state — if OPEN, fail fast with 503
 *  3. Forward the request via http-proxy-middleware
 *  4. Inject X-Tenant-Id, X-User-Id, X-Request-Id upstream headers
 *  5. Record metrics (latency, status code, circuit state)
 */

import { Request, Response, NextFunction, RequestHandler } from 'express';
import { createProxyMiddleware, Options } from 'http-proxy-middleware';
import { AuthenticatedRequest, ServiceConfig } from '../types';
import { getOrCreateBreaker, CircuitOpenError } from '../circuitbreaker/breaker';
import { getServiceByPrefix } from '../config';
import { logger } from '../utils/logger';
import {
  httpRequestsTotal,
  httpRequestDuration,
  activeConnections,
} from '../utils/metrics';

// ── Proxy cache: one proxy instance per service ───────────────────────────────

const PROXY_CACHE = new Map<string, RequestHandler>();

function getProxy(service: ServiceConfig): RequestHandler {
  if (PROXY_CACHE.has(service.id)) return PROXY_CACHE.get(service.id)!;

  const options: Options = {
    target:       service.upstream,
    changeOrigin: true,
    timeout:      service.timeout,
    proxyTimeout: service.timeout,
    on: {
      proxyReq: (proxyReq, req) => {
        const authReq = req as AuthenticatedRequest;
        // Inject gateway-set headers for upstream traceability
        if (authReq.requestId)       proxyReq.setHeader('X-Request-Id',   authReq.requestId);
        if (authReq.tenant?.id)      proxyReq.setHeader('X-Tenant-Id',    authReq.tenant.id);
        if (authReq.tenant?.plan)    proxyReq.setHeader('X-Tenant-Plan',  authReq.tenant.plan);
        if (authReq.user?.sub)       proxyReq.setHeader('X-User-Id',      authReq.user.sub);
        if (authReq.user?.roles)     proxyReq.setHeader('X-User-Roles',   authReq.user.roles.join(','));
        // Remove the raw Authorization header from upstream (use X-User-Id instead)
        proxyReq.removeHeader('x-api-key');
      },
      error: (err, req, res) => {
        const authReq = req as AuthenticatedRequest;
        logger.error('Proxy error', {
          service:   service.id,
          requestId: authReq.requestId,
          error:     err.message,
        });
        if (!res.headersSent) {
          (res as Response).status(502).json({
            success: false,
            error: {
              code:      'BAD_GATEWAY',
              message:   'Upstream service error',
              service:   service.id,
              requestId: authReq.requestId,
            },
          });
        }
      },
    },
  };

  const proxy = createProxyMiddleware(options);
  PROXY_CACHE.set(service.id, proxy);
  return proxy;
}

// ── Main proxy handler ────────────────────────────────────────────────────────

export async function proxyHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const service = getServiceByPrefix(req.path);

  if (!service) {
    res.status(404).json({
      success: false,
      error: { code: 'NO_ROUTE', message: `No service handles path: ${req.path}` },
    });
    return;
  }

  // ── Service access check ────────────────────────────────────────────────
  if (req.tenant && !req.tenant.enabledServices.includes(service.id)) {
    res.status(403).json({
      success: false,
      error: {
        code:    'SERVICE_NOT_ENABLED',
        message: `Service '${service.id}' is not available on your plan (${req.tenant.plan})`,
      },
    });
    return;
  }

  const start = Date.now();
  activeConnections.inc();

  // ── Circuit breaker wrapper ─────────────────────────────────────────────
  const proxy = getProxy(service);

  const proxyFn = () =>
    new Promise<void>((resolve, reject) => {
      const wrappedRes = res as Response & { _proxyResolved?: boolean };

      res.on('finish', () => {
        activeConnections.dec();
        const ms = Date.now() - start;
        const statusCode = String(res.statusCode);
        const tenant = req.tenant;

        httpRequestsTotal.inc({
          method:      req.method,
          service:     service.id,
          status_code: statusCode,
          tenant_plan: tenant?.plan ?? 'unknown',
        });
        httpRequestDuration.observe(
          { method: req.method, service: service.id, status_code: statusCode },
          ms,
        );
        resolve();
      });

      res.on('error', (err) => {
        activeConnections.dec();
        reject(err);
      });

      proxy(req, res, (err) => {
        if (err) reject(err);
      });
    });

  // Wrap in circuit breaker
  if (service.circuitBreaker.enabled) {
    const breaker = getOrCreateBreaker(service, proxyFn as never);
    try {
      await breaker.fire();
    } catch (err) {
      activeConnections.dec();
      if (err instanceof CircuitOpenError) {
        res.status(503).json({
          success: false,
          error: {
            code:    'SERVICE_UNAVAILABLE',
            message: `${service.name} is temporarily unavailable. Please try again shortly.`,
            service: service.id,
          },
        });
        return;
      }
      next(err);
    }
  } else {
    await proxyFn();
  }
}
