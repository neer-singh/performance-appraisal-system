const OIDC_AUTHORITY = import.meta.env.VITE_OIDC_AUTHORITY || 'http://localhost:8080/realms/appraisal';
const OIDC_CLIENT_ID = import.meta.env.VITE_OIDC_CLIENT_ID || 'appraisal-web';
const REDIRECT_URI = typeof window !== 'undefined' ? `${window.location.origin}/` : 'http://localhost:5173/';

const TOKEN_STORAGE_KEY = 'pas_oidc_access_token';
const VERIFIER_STORAGE_KEY = 'pas_oidc_pkce_verifier';

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function createPkceChallenge(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return base64UrlEncode(new Uint8Array(digest));
}

export function getStoredSsoToken(): string | null {
  return sessionStorage.getItem(TOKEN_STORAGE_KEY);
}

export function clearSsoToken() {
  sessionStorage.removeItem(TOKEN_STORAGE_KEY);
}

export async function startAndotechSsoLogin() {
  const random = crypto.getRandomValues(new Uint8Array(32));
  const verifier = base64UrlEncode(random);
  const challenge = await createPkceChallenge(verifier);
  sessionStorage.setItem(VERIFIER_STORAGE_KEY, verifier);

  const authUrl = new URL(`${OIDC_AUTHORITY}/protocol/openid-connect/auth`);
  authUrl.searchParams.set('client_id', OIDC_CLIENT_ID);
  authUrl.searchParams.set('redirect_uri', REDIRECT_URI);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', 'openid email profile');
  authUrl.searchParams.set('code_challenge', challenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  // Hint Google Workspace / Keycloak to restrict to AndorTech company domain
  authUrl.searchParams.set('hd', 'andortech.com');

  window.location.assign(authUrl.toString());
}

export async function completeSsoCallbackIfPresent(): Promise<string | null> {
  const url = new URL(window.location.href);
  const code = url.searchParams.get('code');
  const verifier = sessionStorage.getItem(VERIFIER_STORAGE_KEY);
  if (!code || !verifier) return null;

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: OIDC_CLIENT_ID,
    code,
    redirect_uri: REDIRECT_URI,
    code_verifier: verifier,
  });

  const resp = await fetch(`${OIDC_AUTHORITY}/protocol/openid-connect/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  sessionStorage.removeItem(VERIFIER_STORAGE_KEY);
  url.searchParams.delete('code');
  url.searchParams.delete('session_state');
  url.searchParams.delete('iss');
  window.history.replaceState({}, '', url.pathname + url.search);

  if (!resp.ok) {
    throw new Error('Failed to complete Andotech SSO token exchange.');
  }
  const payload = (await resp.json()) as { access_token?: string };
  if (payload.access_token) {
    sessionStorage.setItem(TOKEN_STORAGE_KEY, payload.access_token);
    return payload.access_token;
  }
  return null;
}
