import { resolveIdentityMode } from '@/lib/identityMode';

describe('resolveIdentityMode', () => {
  it('uses the configured mode when valid', () => {
    expect(resolveIdentityMode('development', 'production')).toBe('development');
    expect(resolveIdentityMode('cloudflare', 'development')).toBe('cloudflare');
    expect(resolveIdentityMode('password', 'production')).toBe('password');
  });

  it('falls back to the build environment when unset or invalid', () => {
    expect(resolveIdentityMode('', 'production')).toBe('cloudflare');
    expect(resolveIdentityMode(undefined, 'test')).toBe('development');
    expect(resolveIdentityMode('bogus', 'production')).toBe('cloudflare');
  });
});
