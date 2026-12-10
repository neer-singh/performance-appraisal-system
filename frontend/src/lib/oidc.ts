const SSO_PROVIDER = import.meta.env.VITE_SSO_PROVIDER || 'keycloak'; // 'entra' | 'keycloak'
const ENTRA_TENANT_ID = import.meta.env.VITE_ENTRA_TENANT_ID || '';
const OIDC_AUTHORITY = import.meta.env.VITE_OIDC_AUTHORITY || 'http://localhost:8080/realms/appraisal';
const OIDC_CLIENT_ID = import.meta.env.VITE_OIDC_CLIENT_ID || 'appraisal-web';
const REDIRECT_URI = typeof window !== 'undefined' ? `${window.location.origin}/` : 'http://localhost:5173/';

const TOKEN_STORAGE_KEY = 'pas_oidc_access_token';
const VERIFIER_STORAGE_KEY = 'pas_oidc_pkce_verifier';

function getAuthEndpoint(): string {
  if (SSO_PROVIDER === 'entra' && ENTRA_TENANT_ID) {
    return `https://login.microsoftonline.com/${ENTRA_TENANT_ID}/oauth2/v2.0/authorize`;
  }
  return `${OIDC_AUTHORITY}/protocol/openid-connect/auth`;
}

function getTokenEndpoint(): string {
  if (SSO_PROVIDER === 'entra' && ENTRA_TENANT_ID) {
    return `https://login.microsoftonline.com/${ENTRA_TENANT_ID}/oauth2/v2.0/token`;
  }
  return `${OIDC_AUTHORITY}/protocol/openid-connect/token`;
}

function getScopes(): string {
  if (SSO_PROVIDER === 'entra' && ENTRA_TENANT_ID) {
    return `openid profile email api://${OIDC_CLIENT_ID}/access_as_user`;
  }
  return 'openid email profile';
}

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

export async function startAndotechSsoLogin(): Promise<{ ok: boolean; error?: string }> {
  if (SSO_PROVIDER !== 'entra') {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);
    try {
      const probe = await fetch(`${OIDC_AUTHORITY}/.well-known/openid-configuration`, {
        signal: controller.signal,
      });
      if (!probe.ok) {
        return {
          ok: false,
          error: `AndorTech SSO server (${OIDC_AUTHORITY}) returned HTTP ${probe.status}. Start Keycloak with '--profile keycloak' or use Local Dev QA Switcher.`,
        };
      }
    } catch {
      return {
        ok: false,
        error: `AndorTech SSO server (${OIDC_AUTHORITY}) is not started yet. Start it with 'docker compose -f infra/docker-compose.yml --profile keycloak up -d' or use Local Dev QA Switcher.`,
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  const random = crypto.getRandomValues(new Uint8Array(32));
  const verifier = base64UrlEncode(random);
  const challenge = await createPkceChallenge(verifier);
  sessionStorage.setItem(VERIFIER_STORAGE_KEY, verifier);

  const authUrl = new URL(getAuthEndpoint());
  authUrl.searchParams.set('client_id', OIDC_CLIENT_ID);
  authUrl.searchParams.set('redirect_uri', REDIRECT_URI);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', getScopes());
  authUrl.searchParams.set('code_challenge', challenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  authUrl.searchParams.set('domain_hint', 'andortech.com');

  window.location.assign(authUrl.toString());
  return { ok: true };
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

  const resp = await fetch(getTokenEndpoint(), {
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
    throw new Error('Failed to complete AndorTech SSO token exchange.');
  }
  const payload = (await resp.json()) as { access_token?: string };
  if (payload.access_token) {
    sessionStorage.setItem(TOKEN_STORAGE_KEY, payload.access_token);
    return payload.access_token;
  }
  return null;
}
