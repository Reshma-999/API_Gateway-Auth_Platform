/**
 * gateway/src/circuitbreaker/breaker.ts
 * ──────────────────────────────────────
 * Per-service circuit breakers using opossum.
 *
 * States:
 *   CLOSED    → normal operation, requests pass through
 *   OPEN      → breaker tripped; requests fail fast with 503
 *   HALF_OPEN → probe requests allowed; if they succeed, close again
 *
 * This is what maintains 99.9% uptime during downstream failures:
 * the gateway stops hammering a failing service and returns fast
 * fallback responses instead of queuing requests that will all timeout.
 *
 * Metrics are tracked per-service and exposed via Prometheus.
 */

import CircuitBreaker from 'opossum';
import { ServiceConfig, CircuitBreakerStats } from '../types';
import { logger } from '../utils/logger';
import {
  circuitBreakerState,
  circuitBreakerTrips,
} from '../utils/metrics';

const STATE_MAP = { CLOSED: 0, OPEN: 1, 'HALF_OPEN': 2 };

export type ProxyFn = (...args: unknown[]) => Promise<unknown>;

const BREAKERS = new Map<string, CircuitBreaker<unknown[], unknown>>();

// ── Factory ───────────────────────────────────────────────────────────────────

export function getOrCreateBreaker(
  service: ServiceConfig,
  fn: ProxyFn,
): CircuitBreaker<unknown[], unknown> {
  if (BREAKERS.has(service.id)) {
    return BREAKERS.get(service.id)!;
  }

  const breaker = new CircuitBreaker(fn, {
    name:                 service.id,
    timeout:              service.timeout,
    errorThresholdPercentage: service.circuitBreaker.threshold,
    resetTimeout:         service.circuitBreaker.resetTimeout,
    volumeThreshold:      service.circuitBreaker.volumeThreshold,
    rollingCountBuckets:  10,
    rollingCountTimeout:  10_000, // 10-second rolling window
    enabled:              service.circuitBreaker.enabled,
  });

  // ── Event hooks ───────────────────────────────────────────────────────────

  breaker.on('open', () => {
    logger.warn('Circuit breaker OPENED', { service: service.id });
    circuitBreakerState.set({ service: service.id }, STATE_MAP['OPEN']);
    circuitBreakerTrips.inc({ service: service.id });
  });

  breaker.on('close', () => {
    logger.info('Circuit breaker CLOSED', { service: service.id });
    circuitBreakerState.set({ service: service.id }, STATE_MAP['CLOSED']);
  });

  breaker.on('halfOpen', () => {
    logger.info('Circuit breaker HALF_OPEN — probing', { service: service.id });
    circuitBreakerState.set({ service: service.id }, STATE_MAP['HALF_OPEN']);
  });

  breaker.on('fallback', () => {
    logger.debug('Circuit breaker fallback triggered', { service: service.id });
  });

  breaker.on('success', (result, latencyMs) => {
    logger.debug('CB success', { service: service.id, latencyMs });
  });

  breaker.on('timeout', () => {
    logger.warn('CB timeout', { service: service.id, timeout: service.timeout });
  });

  breaker.on('reject', () => {
    logger.warn('CB reject (circuit open)', { service: service.id });
  });

  // Register fallback: return a gateway-level error response
  breaker.fallback(() => {
    throw new CircuitOpenError(service.id);
  });

  // Initialise Prometheus gauge to CLOSED
  circuitBreakerState.set({ service: service.id }, STATE_MAP['CLOSED']);

  BREAKERS.set(service.id, breaker);
  return breaker;
}

// ── Stats ─────────────────────────────────────────────────────────────────────

export function getBreakerStats(serviceId: string): CircuitBreakerStats | null {
  const breaker = BREAKERS.get(serviceId);
  if (!breaker) return null;

  const stats = breaker.stats;
  const stateStr = breaker.opened ? 'OPEN' : breaker.halfOpen ? 'HALF_OPEN' : 'CLOSED';

  return {
    state:           stateStr,
    failures:        stats.failures,
    successes:       stats.successes,
    fallbacks:       stats.fallbacks,
    latencyMean:     stats.latencyMean,
    latencyP99:      stats.percentiles[0.99] ?? 0,
    lastStateChange: new Date(),
  };
}

export function getAllBreakerStats(): Record<string, CircuitBreakerStats> {
  const result: Record<string, CircuitBreakerStats> = {};
  for (const [id] of BREAKERS) {
    const stats = getBreakerStats(id);
    if (stats) result[id] = stats;
  }
  return result;
}

// ── Error ─────────────────────────────────────────────────────────────────────

export class CircuitOpenError extends Error {
  public readonly statusCode = 503;
  public readonly serviceId: string;

  constructor(serviceId: string) {
    super(`Service ${serviceId} is temporarily unavailable (circuit open)`);
    this.name = 'CircuitOpenError';
    this.serviceId = serviceId;
  }
}
