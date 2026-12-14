import { describe, expect, it } from '@jest/globals';
import { resolveIdentityMode } from '@/lib/identityMode';

describe('resolveIdentityMode', () => {
  it('uses Cloudflare Access only when configured', () => {
    expect(resolveIdentityMode('cloudflare')).toBe('cloudflare');
  });

  it('defaults to password sign-in', () => {
    expect(resolveIdentityMode('password')).toBe('password');
    expect(resolveIdentityMode('development')).toBe('password');
    expect(resolveIdentityMode('')).toBe('password');
  });
});
