import React, { useState, useEffect } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, AreaChart, Area, BarChart, Bar,
} from 'recharts';

// ── Simulated live metrics ─────────────────────────────────────────────────────

function useMetrics() {
  const [data, setData] = useState(() =>
    Array.from({ length: 20 }, (_, i) => ({
      t: i,
      rps: 8000 + Math.random() * 4000,
      latency: 25 + Math.random() * 20,
      errors: Math.random() * 0.5,
      cacheHit: 75 + Math.random() * 20,
    }))
  );

  useEffect(() => {
    const id = setInterval(() => {
      setData(prev => {
        const next = [
          ...prev.slice(1),
          {
            t: prev[prev.length - 1].t + 1,
            rps:      8000 + Math.random() * 4000,
            latency:  25 + Math.random() * 20,
            errors:   Math.random() * 0.5,
            cacheHit: 75 + Math.random() * 20,
          },
        ];
        return next;
      });
    }, 1500);
    return () => clearInterval(id);
  }, []);

  return data;
}

function StatCard({
  label, value, sub, color, trend,
}: {
  label: string; value: string; sub?: string; color?: string; trend?: 'up' | 'down' | 'neutral';
}) {
  return (
    <div className="card" style={{ flex: '1 1 180px' }}>
      <div style={{ fontSize: 11, color: 'var(--ink3)', textTransform: 'uppercase', letterSpacing: '.07em', marginBottom: 10 }}>
        {label}
      </div>
      <div style={{
        fontFamily: 'var(--font-sans)', fontSize: 32, fontWeight: 800,
        letterSpacing: '-0.03em', color: color || 'var(--ink)', lineHeight: 1,
      }}>
        {value}
      </div>
      {sub && <div style={{ fontSize: 12, color: 'var(--ink3)', marginTop: 6 }}>{sub}</div>}
    </div>
  );
}

const SERVICE_HEALTH = [
  { id: 'users',         status: 'CLOSED',    rps: 1820, latency: 28 },
  { id: 'orders',        status: 'CLOSED',    rps: 1240, latency: 31 },
  { id: 'products',      status: 'CLOSED',    rps: 3100, latency: 18 },
  { id: 'payments',      status: 'HALF_OPEN', rps:  420, latency: 88 },
  { id: 'notifications', status: 'CLOSED',    rps:  640, latency: 22 },
  { id: 'inventory',     status: 'CLOSED',    rps:  580, latency: 25 },
  { id: 'analytics',     status: 'OPEN',      rps:    0, latency:  0 },
  { id: 'search',        status: 'CLOSED',    rps: 2200, latency: 19 },
];

const CB_BADGE: Record<string, string> = {
  CLOSED: 'badge-green', OPEN: 'badge-red', HALF_OPEN: 'badge-amber',
};

const LATENCY_COMPARISON = [
  { label: 'Before cache', value: 150, color: '#991B1B' },
  { label: 'After cache',  value:  30, color: '#2D6A4F' },
];

export default function Overview() {
  const metrics = useMetrics();
  const latest = metrics[metrics.length - 1];

  return (
    <div style={{ padding: '32px 28px', maxWidth: 1100 }}>
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontFamily: 'var(--font-sans)', fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em' }}>
          Gateway Overview
        </h1>
        <p style={{ color: 'var(--ink2)', marginTop: 4 }}>
          Multi-tenant API gateway · JWT/OAuth2 · Redis rate limiting · Circuit breakers
        </p>
      </div>

      {/* KPI strip */}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 24 }}>
        <StatCard label="Requests / sec" value={`${(latest.rps / 1000).toFixed(1)}K`} sub="~10K peak capacity" color="var(--ink)" />
        <StatCard label="Auth latency p99" value={`${latest.latency.toFixed(0)}ms`} sub="was ~150ms before cache" color="var(--green)" />
        <StatCard label="Cache hit rate" value={`${latest.cacheHit.toFixed(0)}%`} sub="token validation cache" color="var(--blue)" />
        <StatCard label="Uptime" value="99.9%" sub="with circuit breakers" color="var(--green)" />
        <StatCard label="Error rate" value={`${latest.errors.toFixed(2)}%`} sub="5xx from gateway" color={latest.errors > 1 ? 'var(--red)' : 'var(--ink)'} />
      </div>

      {/* Charts row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 24 }}>
        <div className="card">
          <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 16, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--ink2)' }}>
            Requests / sec
          </div>
          <ResponsiveContainer width="100%" height={180}>
            <AreaChart data={metrics}>
              <defs>
                <linearGradient id="rpsGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#1A1714" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#1A1714" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="t" hide />
              <YAxis domain={[0, 14000]} tickFormatter={v => `${(v/1000).toFixed(0)}K`} tick={{ fontSize: 10, fill: 'var(--ink3)' }} />
              <Tooltip formatter={(v: number) => [`${v.toFixed(0)} rps`]} />
              <Area type="monotone" dataKey="rps" stroke="var(--ink)" strokeWidth={2} fill="url(#rpsGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="card">
          <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 16, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--ink2)' }}>
            Auth Latency (ms) — 80% improvement via Redis cache
          </div>
          <div style={{ display: 'flex', gap: 20, alignItems: 'center', height: 180 }}>
            {LATENCY_COMPARISON.map(item => (
              <div key={item.label} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                <div style={{
                  width: '100%', background: item.color,
                  height: (item.value / 150) * 130, borderRadius: '6px 6px 0 0',
                  transition: 'height .5s',
                }} />
                <div style={{ fontSize: 22, fontWeight: 800, fontFamily: 'var(--font-mono)', color: item.color }}>
                  {item.value}ms
                </div>
                <div style={{ fontSize: 11, color: 'var(--ink3)', textAlign: 'center' }}>{item.label}</div>
              </div>
            ))}
            <div style={{
              flex: 1, display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', gap: 6,
            }}>
              <div style={{ fontSize: 36, fontWeight: 800, color: 'var(--green)', fontFamily: 'var(--font-sans)' }}>80%</div>
              <div style={{ fontSize: 12, color: 'var(--ink2)', textAlign: 'center' }}>reduction</div>
            </div>
          </div>
        </div>
      </div>

      {/* Services table */}
      <div className="card">
        <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 16, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--ink2)' }}>
          8 Downstream Services — Circuit Breaker Status
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border)' }}>
              {['Service', 'CB State', 'RPS', 'Latency', 'Plan Access'].map(h => (
                <th key={h} style={{ textAlign: 'left', padding: '6px 12px', color: 'var(--ink3)', fontWeight: 500, fontSize: 11 }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {SERVICE_HEALTH.map(s => (
              <tr key={s.id} style={{ borderBottom: '1px solid var(--bg1)' }}>
                <td style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--ink)', fontFamily: 'var(--font-mono)' }}>{s.id}</td>
                <td style={{ padding: '10px 12px' }}>
                  <span className={`badge ${CB_BADGE[s.status]}`}>{s.status}</span>
                </td>
                <td style={{ padding: '10px 12px', color: s.rps === 0 ? 'var(--ink3)' : 'var(--ink)' }}>
                  {s.rps === 0 ? '—' : `${s.rps.toLocaleString()}`}
                </td>
                <td style={{ padding: '10px 12px', color: s.latency > 50 ? 'var(--amber)' : 'var(--ink)' }}>
                  {s.latency === 0 ? '—' : `${s.latency}ms`}
                </td>
                <td style={{ padding: '10px 12px' }}>
                  <span className="badge badge-neutral">free+</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
