/**
 * gateway/src/auth/oauth2.ts
 * ──────────────────────────
 * OAuth2 Authorization Code + Client Credentials flows.
 */

import axios from 'axios';
import { env } from '../config';
import { logger } from '../utils/logger';
import { OAuth2TokenResponse, TokenIntrospectionResult } from '../types';
import { AuthenticationError } from './jwt';

// ── Client Credentials flow ───────────────────────────────────────────────────

export async function clientCredentialsGrant(
  clientId: string,
  clientSecret: string,
  scope: string,
): Promise<OAuth2TokenResponse> {
  if (!env.OAUTH2_TOKEN_URL) {
    throw new Error('OAUTH2_TOKEN_URL not configured');
  }

  const params = new URLSearchParams({
    grant_type:    'client_credentials',
    client_id:     clientId,
    client_secret: clientSecret,
    scope,
  });

  try {
    const { data } = await axios.post<OAuth2TokenResponse>(
      env.OAUTH2_TOKEN_URL,
      params.toString(),
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } },
    );
    return data;
  } catch (err) {
    logger.error('Client credentials grant failed', { error: err });
    throw new AuthenticationError('OAuth2 client credentials grant failed');
  }
}

// ── Authorization Code exchange ───────────────────────────────────────────────

export async function exchangeAuthorizationCode(
  code: string,
  redirectUri: string,
): Promise<OAuth2TokenResponse> {
  if (!env.OAUTH2_TOKEN_URL || !env.OAUTH2_CLIENT_ID || !env.OAUTH2_CLIENT_SECRET) {
    throw new Error('OAuth2 not fully configured');
  }

  const params = new URLSearchParams({
    grant_type:    'authorization_code',
    code,
    redirect_uri:  redirectUri,
    client_id:     env.OAUTH2_CLIENT_ID,
    client_secret: env.OAUTH2_CLIENT_SECRET,
  });

  try {
    const { data } = await axios.post<OAuth2TokenResponse>(
      env.OAUTH2_TOKEN_URL,
      params.toString(),
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } },
    );
    return data;
  } catch (err) {
    logger.error('Authorization code exchange failed', { error: err });
    throw new AuthenticationError('Authorization code exchange failed');
  }
}

// ── Token introspection (RFC 7662) ────────────────────────────────────────────

export async function introspectToken(token: string): Promise<TokenIntrospectionResult> {
  if (!env.OAUTH2_TOKEN_URL) {
    return { active: false };
  }

  const introspectUrl = env.OAUTH2_TOKEN_URL.replace('/token', '/introspect');
  const credentials = Buffer.from(
    `${env.OAUTH2_CLIENT_ID}:${env.OAUTH2_CLIENT_SECRET}`
  ).toString('base64');

  try {
    const { data } = await axios.post<TokenIntrospectionResult>(
      introspectUrl,
      new URLSearchParams({ token }).toString(),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Basic ${credentials}`,
        },
      },
    );
    return data;
  } catch (err) {
    logger.warn('Token introspection failed', { error: err });
    return { active: false };
  }
}

// ── Build authorization URL ───────────────────────────────────────────────────

export function buildAuthorizationUrl(
  state: string,
  scope: string = 'openid profile email',
): string {
  if (!env.OAUTH2_AUTHORIZATION_URL || !env.OAUTH2_CLIENT_ID || !env.OAUTH2_CALLBACK_URL) {
    throw new Error('OAuth2 not configured');
  }
  const url = new URL(env.OAUTH2_AUTHORIZATION_URL);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', env.OAUTH2_CLIENT_ID);
  url.searchParams.set('redirect_uri', env.OAUTH2_CALLBACK_URL);
  url.searchParams.set('scope', scope);
  url.searchParams.set('state', state);
  return url.toString();
}
