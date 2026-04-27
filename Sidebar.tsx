import React from 'react';

const NAV = [
  { id: 'overview',  label: 'Overview',       icon: '◈' },
  { id: 'auth',      label: 'Auth & Tokens',  icon: '⬡' },
  { id: 'tenants',   label: 'Tenants',        icon: '◷' },
  { id: 'services',  label: 'Services',       icon: '◎' },
  { id: 'ratelimit', label: 'Rate Limiting',  icon: '◐' },
];

interface SidebarProps { active: string; onNav: (id: string) => void; }

export default function Sidebar({ active, onNav }: SidebarProps) {
  return (
    <aside style={{
      width: 220, minHeight: '100vh',
      background: 'var(--surface)', borderRight: '1px solid var(--border)',
      display: 'flex', flexDirection: 'column', flexShrink: 0,
    }}>
      <div style={{ padding: '24px 20px 20px', borderBottom: '1px solid var(--border)' }}>
        <div style={{ fontFamily: 'var(--font-sans)', fontWeight: 800, fontSize: 16, letterSpacing: '-0.02em' }}>
          API<span style={{ color: 'var(--ink2)' }}>Gateway</span>
        </div>
        <div style={{ fontSize: 11, color: 'var(--ink3)', marginTop: 3, fontFamily: 'var(--font-mono)' }}>
          Multi-Tenant Platform
        </div>
      </div>

      <nav style={{ padding: '12px 8px', flex: 1 }}>
        {NAV.map(item => (
          <button key={item.id} onClick={() => onNav(item.id)} style={{
            display: 'flex', alignItems: 'center', gap: 10,
            width: '100%', padding: '9px 12px',
            borderRadius: 'var(--radius)', border: 'none',
            background: active === item.id ? 'var(--bg1)' : 'transparent',
            color: active === item.id ? 'var(--ink)' : 'var(--ink2)',
            cursor: 'pointer', fontSize: 13, fontFamily: 'var(--font-sans)',
            fontWeight: active === item.id ? 700 : 500,
            borderLeft: active === item.id ? '2px solid var(--ink)' : '2px solid transparent',
            marginBottom: 2, transition: 'all .12s', textAlign: 'left',
          }}>
            <span style={{ fontSize: 14 }}>{item.icon}</span>
            {item.label}
          </button>
        ))}
      </nav>

      <div style={{
        padding: '16px 20px', borderTop: '1px solid var(--border)',
        fontSize: 11, color: 'var(--ink3)', lineHeight: 1.8,
        fontFamily: 'var(--font-mono)',
      }}>
        <div>Node.js · TypeScript</div>
        <div>Redis · OAuth2</div>
        <div style={{ marginTop: 6, color: 'var(--green)', fontWeight: 600 }}>
          ● 99.9% uptime
        </div>
      </div>
    </aside>
  );
}
