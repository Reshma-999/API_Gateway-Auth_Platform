// ── TenantsPage ────────────────────────────────────────────────────────────────
import React, { useState } from 'react';

const TENANTS = [
  {
    id: 'tenant-free-1', name: 'Acme Corp', plan: 'free',
    rpm: 60, burst: 10,
    services: ['products', 'search'],
    apiKey: 'ak_free_acme_abc123',
  },
  {
    id: 'tenant-pro-1', name: 'Widget Inc', plan: 'pro',
    rpm: 600, burst: 100,
    services: ['users', 'orders', 'products', 'payments', 'notifications', 'search'],
    apiKey: 'ak_pro_widget_xyz789',
  },
  {
    id: 'tenant-ent-1', name: 'MegaCorp', plan: 'enterprise',
    rpm: 6000, burst: 1000,
    services: ['users', 'orders', 'products', 'payments', 'notifications', 'inventory', 'analytics', 'search'],
    apiKey: 'ak_ent_mega_ent999',
  },
];

const ALL_SERVICES = ['users','orders','products','payments','notifications','inventory','analytics','search'];
const PLAN_BADGE: Record<string,string> = { free: 'badge-neutral', pro: 'badge-blue', enterprise: 'badge-green' };

export function TenantsPage() {
  const [selected, setSelected] = useState<string | null>(null);
  const tenant = TENANTS.find(t => t.id === selected);

  return (
    <div style={{ padding: '32px 28px', maxWidth: 1000 }}>
      <h1 style={{ fontFamily: 'var(--font-sans)', fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em', marginBottom: 6 }}>
        Tenants
      </h1>
      <p style={{ color: 'var(--ink2)', marginBottom: 28 }}>
        Multi-tenant isolation — each tenant has its own API key, rate limit plan, and service access.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {TENANTS.map(t => (
            <div key={t.id} className="card" style={{
              cursor: 'pointer', border: selected === t.id ? '2px solid var(--ink)' : '1px solid var(--border)',
              transition: 'all .12s',
            }} onClick={() => setSelected(t.id)}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <span style={{ fontWeight: 700, fontSize: 15 }}>{t.name}</span>
                <span className={`badge ${PLAN_BADGE[t.plan]}`}>{t.plan}</span>
              </div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--ink3)', marginBottom: 8 }}>{t.id}</div>
              <div style={{ display: 'flex', gap: 12, fontSize: 12, color: 'var(--ink2)' }}>
                <span>⟳ {t.rpm} rpm</span>
                <span>⚡ {t.burst} burst</span>
                <span>◈ {t.services.length} services</span>
              </div>
            </div>
          ))}
        </div>
        {tenant ? (
          <div className="card" style={{ animation: 'slide-in .2s ease forwards' }}>
            <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 14, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--ink2)' }}>
              {tenant.name} — Details
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, marginBottom: 16 }}>
              <div style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
                <span style={{ color: 'var(--ink3)', width: 80 }}>API Key</span>
                <span style={{ color: 'var(--ink)', wordBreak: 'break-all' }}>{tenant.apiKey}</span>
              </div>
              <div style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
                <span style={{ color: 'var(--ink3)', width: 80 }}>Plan</span>
                <span className={`badge ${PLAN_BADGE[tenant.plan]}`}>{tenant.plan}</span>
              </div>
              <div style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
                <span style={{ color: 'var(--ink3)', width: 80 }}>Rate limit</span>
                <span>{tenant.rpm} rpm · burst {tenant.burst}</span>
              </div>
            </div>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--ink2)', marginBottom: 10 }}>
              Service Access
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {ALL_SERVICES.map(s => (
                <span key={s} className={`badge ${tenant.services.includes(s) ? 'badge-green' : 'badge-neutral'}`} style={{ opacity: tenant.services.includes(s) ? 1 : 0.4 }}>
                  {tenant.services.includes(s) ? '✓' : '✗'} {s}
                </span>
              ))}
            </div>
          </div>
        ) : (
          <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink3)', fontFamily: 'var(--font-mono)', fontSize: 13 }}>
            ← Select a tenant
          </div>
        )}
      </div>
    </div>
  );
}

// ── RateLimitPage ──────────────────────────────────────────────────────────────

import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { useEffect } from 'react';

function useBuckets() {
  const [buckets, setBuckets] = useState<Record<string, number>>({ 'tenant-free-1': 60, 'tenant-pro-1': 600, 'tenant-ent-1': 6000 });
  const [history, setHistory] = useState<{ t: number; free: number; pro: number; ent: number }[]>([]);

  useEffect(() => {
    const id = setInterval(() => {
      setBuckets(prev => ({
        'tenant-free-1': Math.max(0, Math.min(60,   prev['tenant-free-1'] - Math.floor(Math.random() * 5) + 1)),
        'tenant-pro-1':  Math.max(0, Math.min(600,  prev['tenant-pro-1']  - Math.floor(Math.random() * 20) + 10)),
        'tenant-ent-1':  Math.max(0, Math.min(6000, prev['tenant-ent-1']  - Math.floor(Math.random() * 100) + 80)),
      }));
      setHistory(prev => {
        const h = [...prev.slice(-30), {
          t: prev.length,
          free: Math.floor(Math.random() * 60),
          pro:  Math.floor(Math.random() * 600),
          ent:  Math.floor(Math.random() * 6000),
        }];
        return h;
      });
    }, 1000);
    return () => clearInterval(id);
  }, []);

  return { buckets, history };
}

export function RateLimitPage() {
  const { buckets, history } = useBuckets();

  return (
    <div style={{ padding: '32px 28px', maxWidth: 1000 }}>
      <h1 style={{ fontFamily: 'var(--font-sans)', fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em', marginBottom: 6 }}>
        Rate Limiting
      </h1>
      <p style={{ color: 'var(--ink2)', marginBottom: 28 }}>
        Redis token-bucket — Lua script executes atomically. Works across all gateway replicas.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginBottom: 24 }}>
        {TENANTS.map(t => {
          const current = buckets[t.id];
          const pct = (current / t.burst) * 100;
          return (
            <div className="card" key={t.id}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                <span style={{ fontWeight: 700, fontSize: 14 }}>{t.name}</span>
                <span className={`badge ${PLAN_BADGE[t.plan]}`}>{t.plan}</span>
              </div>
              <div style={{ fontSize: 28, fontWeight: 800, fontFamily: 'var(--font-mono)', marginBottom: 8 }}>
                {current}
                <span style={{ fontSize: 13, color: 'var(--ink3)', fontWeight: 400 }}>/{t.burst}</span>
              </div>
              <div style={{ height: 8, background: 'var(--bg1)', borderRadius: 4, overflow: 'hidden', marginBottom: 8 }}>
                <div style={{
                  height: '100%', borderRadius: 4, transition: 'width .5s',
                  width: `${pct}%`,
                  background: pct > 50 ? 'var(--green)' : pct > 20 ? 'var(--amber)' : 'var(--red)',
                }} />
              </div>
              <div style={{ fontSize: 11, color: 'var(--ink3)', fontFamily: 'var(--font-mono)' }}>
                {t.rpm} rpm · refill {(t.rpm / 60).toFixed(1)} tok/s
              </div>
            </div>
          );
        })}
      </div>
      <div className="card">
        <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 16, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--ink2)' }}>
          Token Consumption Over Time
        </div>
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={history}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="t" hide />
            <YAxis tick={{ fontSize: 10, fill: 'var(--ink3)' }} />
            <Tooltip />
            <Line type="monotone" dataKey="free" stroke="#9B9085" strokeWidth={1.5} dot={false} name="Free" />
            <Line type="monotone" dataKey="pro"  stroke="#1D4ED8" strokeWidth={1.5} dot={false} name="Pro" />
            <Line type="monotone" dataKey="ent"  stroke="#2D6A4F" strokeWidth={2}   dot={false} name="Enterprise" />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// ── ServicesPage ───────────────────────────────────────────────────────────────

const SERVICES_DETAIL = [
  { id: 'users',         upstream: 'http://user-service:3001',         auth: true,  scopes: ['users:read'],         cb: { threshold: 50, reset: '30s' } },
  { id: 'orders',        upstream: 'http://order-service:3002',        auth: true,  scopes: ['orders:read'],        cb: { threshold: 50, reset: '30s' } },
  { id: 'products',      upstream: 'http://product-service:3003',      auth: false, scopes: [],                     cb: { threshold: 50, reset: '20s' } },
  { id: 'payments',      upstream: 'http://payment-service:3004',      auth: true,  scopes: ['payments:write'],     cb: { threshold: 30, reset: '60s' } },
  { id: 'notifications', upstream: 'http://notification-service:3005', auth: true,  scopes: ['notifications:read'], cb: { threshold: 60, reset: '20s' } },
  { id: 'inventory',     upstream: 'http://inventory-service:3006',    auth: true,  scopes: ['inventory:read'],     cb: { threshold: 50, reset: '30s' } },
  { id: 'analytics',     upstream: 'http://analytics-service:3007',    auth: true,  scopes: ['analytics:read'],     cb: { threshold: 70, reset: '15s' } },
  { id: 'search',        upstream: 'http://search-service:3008',       auth: false, scopes: [],                     cb: { threshold: 50, reset: '20s' } },
];

export function ServicesPage() {
  return (
    <div style={{ padding: '32px 28px', maxWidth: 1000 }}>
      <h1 style={{ fontFamily: 'var(--font-sans)', fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em', marginBottom: 6 }}>
        Services
      </h1>
      <p style={{ color: 'var(--ink2)', marginBottom: 28 }}>
        Dynamic routing across 8 microservices. Prefix-matched, circuit-breaker protected.
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {SERVICES_DETAIL.map(s => (
          <div className="card" key={s.id} style={{ display: 'grid', gridTemplateColumns: '120px 1fr 120px 160px', gap: 12, alignItems: 'center' }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: 13 }}>/api/{s.id}</span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink2)' }}>{s.upstream}</span>
            <span>
              {s.auth
                ? <span className="badge badge-amber">🔒 auth</span>
                : <span className="badge badge-green">public</span>}
            </span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <span style={{ fontSize: 10, color: 'var(--ink3)', fontFamily: 'var(--font-mono)' }}>
                CB: {s.cb.threshold}% threshold · reset {s.cb.reset}
              </span>
              {s.scopes.length > 0 && (
                <span style={{ fontSize: 10, color: 'var(--ink3)', fontFamily: 'var(--font-mono)' }}>
                  scopes: {s.scopes.join(', ')}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default TenantsPage;
