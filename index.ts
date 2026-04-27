import { z } from 'zod';
import { ServiceConfig } from '../types';

const EnvSchema = z.object({
  NODE_ENV:               z.enum(['development', 'test', 'production']).default('development'),
  PORT:                   z.coerce.number().default(3000),
  HOST:                   z.string().default('0.0.0.0'),

  // Redis
  REDIS_URL:              z.string().default('redis://localhost:6379'),
  REDIS_KEY_PREFIX:       z.string().default('gw:'),
  REDIS_CONNECT_TIMEOUT:  z.coerce.number().default(5000),

  // JWT
  JWT_SECRET:             z.string().min(32),
  JWT_ISSUER:             z.string().default('api-gateway'),
  JWT_AUDIENCE:           z.string().default('api-gateway'),
  JWT_ACCESS_EXPIRY:      z.string().default('15m'),
  JWT_REFRESH_EXPIRY:     z.string().default('7d'),

  // OAuth2
  OAUTH2_CLIENT_ID:       z.string().optional(),
  OAUTH2_CLIENT_SECRET:   z.string().optional(),
  OAUTH2_AUTHORIZATION_URL: z.string().url().optional(),
  OAUTH2_TOKEN_URL:       z.string().url().optional(),
  OAUTH2_CALLBACK_URL:    z.string().url().optional(),

  // Rate limiting defaults
  RATE_LIMIT_WINDOW_MS:   z.coerce.number().default(60_000),
  RATE_LIMIT_DEFAULT_RPM: z.coerce.number().default(100),

  // Auth cache
  AUTH_CACHE_TTL_MS:      z.coerce.number().default(30_000), // 30s — key for 80% latency improvement

  // Tracing
  LOG_LEVEL:              z.enum(['error', 'warn', 'info', 'debug']).default('info'),
  REQUEST_TIMEOUT_MS:     z.coerce.number().default(30_000),

  // CORS
  ALLOWED_ORIGINS:        z.string().default('http://localhost:5173'),
});

function loadEnv() {
  const result = EnvSchema.safeParse(process.env);
  if (!result.success) {
    const missing = result.error.errors.map((e) => `${e.path.join('.')}: ${e.message}`);
    throw new Error(`Invalid environment variables:\n  ${missing.join('\n  ')}`);
  }
  return result.data;
}

export const env = loadEnv();

// ── Service Registry ──────────────────────────────────────────────────────────
// 8 downstream microservices — dynamically routed by the gateway.

export const SERVICE_REGISTRY: ServiceConfig[] = [
  {
    id: 'users',
    name: 'User Service',
    prefix: '/api/users',
    upstream: process.env.USER_SERVICE_URL || 'http://user-service:3001',
    healthPath: '/health',
    timeout: 5000,
    retries: 2,
    stripPrefix: false,
    requireAuth: true,
    requiredScopes: ['users:read'],
    circuitBreaker: { enabled: true, threshold: 50, resetTimeout: 30_000, volumeThreshold: 10 },
  },
  {
    id: 'orders',
    name: 'Order Service',
    prefix: '/api/orders',
    upstream: process.env.ORDER_SERVICE_URL || 'http://order-service:3002',
    healthPath: '/health',
    timeout: 10_000,
    retries: 3,
    stripPrefix: false,
    requireAuth: true,
    requiredScopes: ['orders:read'],
    circuitBreaker: { enabled: true, threshold: 50, resetTimeout: 30_000, volumeThreshold: 10 },
  },
  {
    id: 'products',
    name: 'Product Service',
    prefix: '/api/products',
    upstream: process.env.PRODUCT_SERVICE_URL || 'http://product-service:3003',
    healthPath: '/health',
    timeout: 5000,
    retries: 2,
    stripPrefix: false,
    requireAuth: false,
    circuitBreaker: { enabled: true, threshold: 50, resetTimeout: 20_000, volumeThreshold: 5 },
  },
  {
    id: 'payments',
    name: 'Payment Service',
    prefix: '/api/payments',
    upstream: process.env.PAYMENT_SERVICE_URL || 'http://payment-service:3004',
    healthPath: '/health',
    timeout: 15_000,
    retries: 1,
    stripPrefix: false,
    requireAuth: true,
    requiredScopes: ['payments:write'],
    circuitBreaker: { enabled: true, threshold: 30, resetTimeout: 60_000, volumeThreshold: 5 },
  },
  {
    id: 'notifications',
    name: 'Notification Service',
    prefix: '/api/notifications',
    upstream: process.env.NOTIFICATION_SERVICE_URL || 'http://notification-service:3005',
    healthPath: '/health',
    timeout: 5000,
    retries: 2,
    stripPrefix: false,
    requireAuth: true,
    requiredScopes: ['notifications:read'],
    circuitBreaker: { enabled: true, threshold: 60, resetTimeout: 20_000, volumeThreshold: 10 },
  },
  {
    id: 'inventory',
    name: 'Inventory Service',
    prefix: '/api/inventory',
    upstream: process.env.INVENTORY_SERVICE_URL || 'http://inventory-service:3006',
    healthPath: '/health',
    timeout: 5000,
    retries: 2,
    stripPrefix: false,
    requireAuth: true,
    requiredScopes: ['inventory:read'],
    circuitBreaker: { enabled: true, threshold: 50, resetTimeout: 30_000, volumeThreshold: 10 },
  },
  {
    id: 'analytics',
    name: 'Analytics Service',
    prefix: '/api/analytics',
    upstream: process.env.ANALYTICS_SERVICE_URL || 'http://analytics-service:3007',
    healthPath: '/health',
    timeout: 20_000,
    retries: 1,
    stripPrefix: false,
    requireAuth: true,
    requiredScopes: ['analytics:read'],
    circuitBreaker: { enabled: true, threshold: 70, resetTimeout: 15_000, volumeThreshold: 5 },
  },
  {
    id: 'search',
    name: 'Search Service',
    prefix: '/api/search',
    upstream: process.env.SEARCH_SERVICE_URL || 'http://search-service:3008',
    healthPath: '/health',
    timeout: 8000,
    retries: 2,
    stripPrefix: false,
    requireAuth: false,
    circuitBreaker: { enabled: true, threshold: 50, resetTimeout: 20_000, volumeThreshold: 10 },
  },
];

export const getServiceByPrefix = (path: string): ServiceConfig | undefined =>
  SERVICE_REGISTRY.find((s) => path.startsWith(s.prefix));
