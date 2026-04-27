/**
 * gateway/src/auth/tenants.ts
 * ────────────────────────────
 * Multi-tenant registry.
 *
 * In production this would be backed by a PostgreSQL database.
 * Here we use an in-memory store with Redis caching for fast lookups.
 *
 * Each tenant has:
 *  - A unique API key (sent in X-API-Key header)
 *  - A rate limit plan (token-bucket parameters)
 *  - A list of enabled downstream services
 *  - Allowed CORS origins
 */

import { v4 as uuidv4 } from 'uuid';
import { Tenant } from '../types';
import { getRedisClient } from '../utils/redis';
import { logger } from '../utils/logger';

const TENANT_CACHE_TTL = 300; // 5 minutes
const TENANT_CACHE_PREFIX = 'tenant:';

// ── In-memory seed data (replace with DB in production) ───────────────────────

const TENANTS: Map<string, Tenant> = new Map([
  ['tenant-free-1', {
    id: 'tenant-free-1',
    name: 'Acme Corp (Free)',
    plan: 'free',
    apiKey: 'ak_free_acme_abc123',
    rateLimitRpm: 60,
    rateLimitBurst: 10,
    allowedOrigins: ['http://localhost:5173'],
    enabledServices: ['products', 'search'],
    createdAt: new Date('2024-01-01'),
    active: true,
  }],
  ['tenant-pro-1', {
    id: 'tenant-pro-1',
    name: 'Widget Inc (Pro)',
    plan: 'pro',
    apiKey: 'ak_pro_widget_xyz789',
    rateLimitRpm: 600,
    rateLimitBurst: 100,
    allowedOrigins: ['https://widget-app.com', 'http://localhost:5173'],
    enabledServices: ['users', 'orders', 'products', 'payments', 'notifications', 'search'],
    createdAt: new Date('2024-01-15'),
    active: true,
  }],
  ['tenant-ent-1', {
    id: 'tenant-ent-1',
    name: 'MegaCorp (Enterprise)',
    plan: 'enterprise',
    apiKey: 'ak_ent_mega_ent999',
    rateLimitRpm: 6000,
    rateLimitBurst: 1000,
    allowedOrigins: ['*'],
    enabledServices: ['users', 'orders', 'products', 'payments', 'notifications', 'inventory', 'analytics', 'search'],
    createdAt: new Date('2024-02-01'),
    active: true,
  }],
]);

const API_KEY_INDEX: Map<string, string> = new Map(
  Array.from(TENANTS.entries()).map(([id, t]) => [t.apiKey, id]),
);

// ── Lookup functions ──────────────────────────────────────────────────────────

export async function getTenantByApiKey(apiKey: string): Promise<Tenant | null> {
  const redis = getRedisClient();
  const cacheKey = `${TENANT_CACHE_PREFIX}key:${apiKey}`;

  try {
    const cached = await redis.get(cacheKey);
    if (cached) return JSON.parse(cached) as Tenant;
  } catch (err) {
    logger.warn('Tenant cache read failed', { error: err });
  }

  const tenantId = API_KEY_INDEX.get(apiKey);
  if (!tenantId) return null;

  const tenant = TENANTS.get(tenantId);
  if (!tenant || !tenant.active) return null;

  try {
    await redis.setex(cacheKey, TENANT_CACHE_TTL, JSON.stringify(tenant));
  } catch (err) {
    logger.warn('Tenant cache write failed', { error: err });
  }

  return tenant;
}

export async function getTenantById(tenantId: string): Promise<Tenant | null> {
  const redis = getRedisClient();
  const cacheKey = `${TENANT_CACHE_PREFIX}id:${tenantId}`;

  try {
    const cached = await redis.get(cacheKey);
    if (cached) return JSON.parse(cached) as Tenant;
  } catch {}

  const tenant = TENANTS.get(tenantId);
  if (!tenant || !tenant.active) return null;

  try {
    await redis.setex(cacheKey, TENANT_CACHE_TTL, JSON.stringify(tenant));
  } catch {}

  return tenant;
}

export function listTenants(): Tenant[] {
  return Array.from(TENANTS.values());
}

export function createTenant(partial: Partial<Tenant> & { name: string; plan: Tenant['plan'] }): Tenant {
  const id = `tenant-${partial.plan}-${uuidv4().slice(0, 8)}`;
  const apiKey = `ak_${partial.plan}_${uuidv4().replace(/-/g, '').slice(0, 20)}`;

  const rpmMap: Record<Tenant['plan'], number> = { free: 60, pro: 600, enterprise: 6000 };
  const burstMap: Record<Tenant['plan'], number> = { free: 10, pro: 100, enterprise: 1000 };

  const tenant: Tenant = {
    id,
    name: partial.name,
    plan: partial.plan,
    apiKey,
    rateLimitRpm: rpmMap[partial.plan],
    rateLimitBurst: burstMap[partial.plan],
    allowedOrigins: partial.allowedOrigins ?? [],
    enabledServices: partial.enabledServices ?? ['products', 'search'],
    createdAt: new Date(),
    active: true,
  };

  TENANTS.set(id, tenant);
  API_KEY_INDEX.set(apiKey, id);
  return tenant;
}

export function isTenantServiceEnabled(tenant: Tenant, serviceId: string): boolean {
  return tenant.enabledServices.includes(serviceId);
}
