import React, { useState } from 'react';
import { gatewayApi } from '../api/gateway';

const DEMO_API_KEY = 'ak_pro_widget_xyz789';
const DEMO_SCOPES  = ['users:read', 'orders:read', 'products:read', 'notifications:read'];

function TokenCard({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden', marginBottom: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 14px', borderBottom: '1px solid var(--border)', background: 'var(--bg1)' }}>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink2)', fontWeight: 600 }}>{label}</span>
        <button className="btn btn-outline" style={{ padding: '3px 10px', fontSize: 11 }} onClick={copy}>
          {copied ? '✓ copied' : 'Copy'}
        </button>
      </div>
      <pre style={{ padding: '12px 14px', fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--ink)', overflowX: 'auto', whiteSpace: 'pre-wrap', wordBreak: 'break-all', maxHeight: 120, lineHeight: 1.5 }}>
        {value}
      </pre>
    </div>
  );
}

export default function AuthPage() {
  const [apiKey, setApiKey]       = useState(DEMO_API_KEY);
  const [userId, setUserId]       = useState('user-demo-001');
  const [scopes, setScopes]       = useState(DEMO_SCOPES.join(' '));
  const [loading, setLoading]     = useState(false);
  const [tokens, setTokens]       = useState<{ access_token: string; refresh_token: string; expires_in: number } | null>(null);
  const [error, setError]         = useState<string | null>(null);

  async function handleIssue() {
    setLoading(true); setError(null);
    try {
      const res = await gatewayApi.issueToken(apiKey, userId, scopes.split(/\s+/));
      setTokens(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleRevoke() {
    if (!tokens?.access_token) return;
    setLoading(true);
    try {
      await gatewayApi.revokeToken(apiKey, tokens.access_token);
      setTokens(null);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Revoke failed');
    } finally {
      setLoading(false);
    }
  }

  function decodePayload(token: string) {
    try {
      const [, b64] = token.split('.');
      return JSON.parse(atob(b64.replace(/-/g,'+').replace(/_/g,'/')));
    } catch { return null; }
  }

  const payload = tokens ? decodePayload(tokens.access_token) : null;

  return (
    <div style={{ padding: '32px 28px', maxWidth: 860 }}>
      <h1 style={{ fontFamily: 'var(--font-sans)', fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em', marginBottom: 6 }}>
        Auth & Tokens
      </h1>
      <p style={{ color: 'var(--ink2)', marginBottom: 28 }}>
        Issue JWT access tokens, inspect payloads, and revoke tokens via the Redis blacklist.
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
        {/* Issue form */}
        <div className="card">
          <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 16, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--ink2)' }}>
            Issue Access Token
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label style={{ fontSize: 11, color: 'var(--ink3)', fontFamily: 'var(--font-mono)', display: 'block', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '.06em' }}>
                X-API-Key (Tenant)
              </label>
              <input className="input" value={apiKey} onChange={e => setApiKey(e.target.value)} />
            </div>
            <div>
              <label style={{ fontSize: 11, color: 'var(--ink3)', fontFamily: 'var(--font-mono)', display: 'block', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '.06em' }}>
                User ID
              </label>
              <input className="input" value={userId} onChange={e => setUserId(e.target.value)} />
            </div>
            <div>
              <label style={{ fontSize: 11, color: 'var(--ink3)', fontFamily: 'var(--font-mono)', display: 'block', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '.06em' }}>
                Scopes (space-separated)
              </label>
              <input className="input" value={scopes} onChange={e => setScopes(e.target.value)} />
              <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {DEMO_SCOPES.map(s => (
                  <span key={s} className="badge badge-blue" style={{ cursor: 'pointer', fontSize: 10 }}
                    onClick={() => setScopes(prev => prev.includes(s) ? prev.replace(s, '').trim() : `${prev} ${s}`.trim())}>
                    {s}
                  </span>
                ))}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <button className="btn btn-primary" onClick={handleIssue} disabled={loading} style={{ flex: 1 }}>
                {loading ? '…' : 'Issue Token'}
              </button>
              {tokens && (
                <button className="btn btn-danger" onClick={handleRevoke} disabled={loading}>
                  Revoke
                </button>
              )}
            </div>
            {error && (
              <div style={{ background: 'var(--red-bg)', border: '1px solid #FECACA', borderRadius: 6, padding: '8px 12px', fontSize: 12, color: 'var(--red)' }}>
                {error}
              </div>
            )}
          </div>
        </div>

        {/* Payload inspector */}
        <div className="card">
          <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 16, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--ink2)' }}>
            JWT Payload Inspector
          </div>
          {payload ? (
            <div>
              {Object.entries(payload).map(([k, v]) => (
                <div key={k} style={{ display: 'flex', gap: 12, borderBottom: '1px solid var(--bg1)', padding: '6px 0' }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink2)', width: 60, flexShrink: 0 }}>{k}</span>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink)', wordBreak: 'break-all' }}>
                    {k === 'exp' || k === 'iat'
                      ? `${v} (${new Date(Number(v) * 1000).toLocaleTimeString()})`
                      : Array.isArray(v) ? v.join(', ') : String(v)}
                  </span>
                </div>
              ))}
              {payload.exp && (
                <div style={{ marginTop: 12 }}>
                  <span className={`badge ${payload.exp * 1000 > Date.now() ? 'badge-green' : 'badge-red'}`}>
                    {payload.exp * 1000 > Date.now() ? '✓ valid' : '✗ expired'}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div style={{ color: 'var(--ink3)', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
              Issue a token to inspect its payload.
            </div>
          )}
        </div>
      </div>

      {/* Token display */}
      {tokens && (
        <div style={{ marginTop: 20, animation: 'slide-in .3s ease forwards' }}>
          <TokenCard label="ACCESS TOKEN (Bearer — expires in 15m)" value={tokens.access_token} />
          <TokenCard label="REFRESH TOKEN (7 days)" value={tokens.refresh_token} />
          <div style={{ fontSize: 12, color: 'var(--ink3)', fontFamily: 'var(--font-mono)' }}>
            ↳ Cached in Redis for {Math.floor(30)}s · Revocation propagates within cache TTL
          </div>
        </div>
      )}
    </div>
  );
}
