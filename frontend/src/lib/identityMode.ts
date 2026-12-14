export type IdentityMode = 'development' | 'cloudflare' | 'password';

/**
 * Resolves how the SPA identifies the user. `PAS_IDENTITY_MODE` is injected at build time
 * (Vite `define`, Docker build arg). Without it, production builds use Cloudflare Access
 * and dev/test builds use the local user switcher. `password` shows a username/password
 * sign-in page backed by gateway sessions. The gateway enforces the real mode:
 * outside Development it ignores the dev-user header regardless of this setting.
 */
export function resolveIdentityMode(
  configured: string | undefined = process.env.PAS_IDENTITY_MODE,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): IdentityMode {
  if (configured === 'development' || configured === 'cloudflare' || configured === 'password') {
    return configured;
  }
  return nodeEnv === 'production' ? 'cloudflare' : 'development';
}

export const isDevelopmentIdentityMode = (): boolean => resolveIdentityMode() === 'development';
