import { Request } from 'express';

// ── Tenant ────────────────────────────────────────────────────────────────────

export interface Tenant {
  id: string;
  name: string;
  plan: 'free' | 'pro' | 'enterprise';
  apiKey: string;
  rateLimitRpm: number;      // requests per minute
  rateLimitBurst: number;    // token-bucket burst size
  allowedOrigins: string[];
  enabledServices: string[];
  createdAt: Date;
  active: boolean;
}

// ── Auth ──────────────────────────────────────────────────────────────────────

export interface JWTPayload {
  sub: string;           // subject (user ID)
  tid: string;           // tenant ID
  email?: string;
  roles: string[];
  scopes: string[];
  iat: number;
  exp: number;
  jti: string;           // JWT ID (for revocation)
}

export interface OAuth2TokenResponse {
  access_token: string;
  refresh_token?: string;
  token_type: 'Bearer';
  expires_in: number;
  scope: string;
}

export interface TokenIntrospectionResult {
  active: boolean;
  sub?: string;
  tid?: string;
  scope?: string;
  exp?: number;
  jti?: string;
}

// ── Request augmentation ──────────────────────────────────────────────────────

export interface AuthenticatedRequest extends Request {
  tenant?: Tenant;
  user?: JWTPayload;
  requestId?: string;
  startTime?: number;
}

// ── Rate limit ────────────────────────────────────────────────────────────────

export interface RateLimitState {
  tokens: number;
  lastRefill: number;
  totalRequests: number;
  windowRequests: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
  retryAfter?: number;
}

// ── Circuit breaker ───────────────────────────────────────────────────────────

export type CircuitBreakerState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface CircuitBreakerStats {
  state: CircuitBreakerState;
  failures: number;
  successes: number;
  fallbacks: number;
  latencyMean: number;
  latencyP99: number;
  lastStateChange: Date;
}

// ── Service registry ──────────────────────────────────────────────────────────

export interface ServiceConfig {
  id: string;
  name: string;
  prefix: string;            // URL prefix to match, e.g. /api/users
  upstream: string;          // upstream URL, e.g. http://user-service:3001
  healthPath: string;        // health check path
  timeout: number;           // ms
  retries: number;
  stripPrefix: boolean;
  requireAuth: boolean;
  requiredScopes?: string[];
  circuitBreaker: {
    enabled: boolean;
    threshold: number;       // failure % to open
    resetTimeout: number;    // ms before trying HALF_OPEN
    volumeThreshold: number; // min requests before tripping
  };
}

// ── Metrics ───────────────────────────────────────────────────────────────────

export interface RequestMetrics {
  requestId: string;
  tenantId: string;
  service: string;
  method: string;
  path: string;
  statusCode: number;
  durationMs: number;
  fromCache: boolean;
  circuitBreakerState: CircuitBreakerState;
  timestamp: Date;
}

// ── API response helpers ──────────────────────────────────────────────────────

export interface ApiError {
  code: string;
  message: string;
  details?: unknown;
  requestId?: string;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: ApiError;
  meta?: {
    requestId: string;
    timestamp: string;
    duration?: number;
  };
}
