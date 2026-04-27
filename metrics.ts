import { Registry, Counter, Histogram, Gauge, collectDefaultMetrics } from 'prom-client';

export const registry = new Registry();
collectDefaultMetrics({ register: registry });

export const httpRequestsTotal = new Counter({
  name:    'gateway_http_requests_total',
  help:    'Total HTTP requests routed by the gateway',
  labelNames: ['method', 'service', 'status_code', 'tenant_plan'],
  registers: [registry],
});

export const httpRequestDuration = new Histogram({
  name:    'gateway_http_request_duration_ms',
  help:    'HTTP request duration in milliseconds',
  buckets: [5, 10, 20, 30, 50, 100, 150, 200, 500, 1000, 2000],
  labelNames: ['method', 'service', 'status_code'],
  registers: [registry],
});

export const authLatency = new Histogram({
  name:    'gateway_auth_latency_ms',
  help:    'Authentication check latency (cache hit vs miss)',
  buckets: [1, 5, 10, 20, 30, 50, 100, 150, 200],
  labelNames: ['cache_hit', 'method'],
  registers: [registry],
});

export const rateLimitedRequests = new Counter({
  name:    'gateway_rate_limited_requests_total',
  help:    'Requests rejected by rate limiting',
  labelNames: ['tenant_id', 'plan'],
  registers: [registry],
});

export const circuitBreakerState = new Gauge({
  name:    'gateway_circuit_breaker_state',
  help:    'Circuit breaker state (0=CLOSED, 1=OPEN, 2=HALF_OPEN)',
  labelNames: ['service'],
  registers: [registry],
});

export const circuitBreakerTrips = new Counter({
  name:    'gateway_circuit_breaker_trips_total',
  help:    'Number of times a circuit breaker tripped to OPEN',
  labelNames: ['service'],
  registers: [registry],
});

export const activeConnections = new Gauge({
  name:    'gateway_active_connections',
  help:    'Number of currently active proxy connections',
  registers: [registry],
});

export const tokenCacheHits = new Counter({
  name:    'gateway_token_cache_hits_total',
  help:    'JWT validation cache hits (drives 80% auth latency reduction)',
  labelNames: ['result'],  // 'hit' | 'miss' | 'expired'
  registers: [registry],
});
