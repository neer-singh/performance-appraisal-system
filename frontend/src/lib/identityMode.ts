export type IdentityMode = 'cloudflare' | 'password';

/**
 * How the SPA identifies the user. `PAS_IDENTITY_MODE` is injected at build time (Vite `define`,
 * Docker build arg). `password` (default) shows the sign-in page backed by gateway sessions;
 * `cloudflare` relies on Cloudflare Access in front of the app.
 */
export function resolveIdentityMode(
  configured: string | undefined = process.env.PAS_IDENTITY_MODE,
): IdentityMode {
  return configured === 'cloudflare' ? 'cloudflare' : 'password';
}
