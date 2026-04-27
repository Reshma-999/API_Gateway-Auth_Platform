const BASE = import.meta.env.VITE_GATEWAY_URL || 'http://localhost:3000';

async function req<T>(
  path: string,
  opts: RequestInit = {},
  apiKey?: string,
  token?: string,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(apiKey && { 'X-API-Key': apiKey }),
    ...(token  && { Authorization: `Bearer ${token}` }),
  };
  const res = await fetch(`${BASE}${path}`, { ...opts, headers: { ...headers, ...opts.headers as Record<string,string> } });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error?.message ?? `HTTP ${res.status}`);
  return json;
}

export const gatewayApi = {
  health:         () => req<Record<string,unknown>>('/health'),
  deepHealth:     () => req<Record<string,unknown>>('/health/deep'),
  circuitBreakers:(apiKey: string, token: string) => req<{ success: boolean; data: Record<string,unknown> }>('/admin/circuit-breakers', {}, apiKey, token),
  listTenants:    (apiKey: string, token: string) => req<{ success: boolean; data: unknown[] }>('/admin/tenants', {}, apiKey, token),
  issueToken:     (apiKey: string, userId: string, scopes: string[]) =>
    req<{ success: boolean; data: { access_token: string; refresh_token: string; expires_in: number } }>(
      '/auth/token',
      { method: 'POST', body: JSON.stringify({ userId, scopes }) },
      apiKey,
    ),
  revokeToken:    (apiKey: string, token: string) =>
    req('/auth/revoke', { method: 'POST' }, apiKey, token),
};
