import { describe, expect, it } from 'vitest';
import { getAuthRedirectUrl, isPasswordRecoveryLink } from './authRedirect';

describe('auth redirect helpers', () => {
  it('keeps the configured Vite base path in the redirect URL', () => {
    expect(getAuthRedirectUrl('https://example.com', '/km-exam/')).toBe('https://example.com/km-exam/');
  });

  it('recognizes password recovery and invitation links', () => {
    expect(isPasswordRecoveryLink('#access_token=token&type=recovery')).toBe(true);
    expect(isPasswordRecoveryLink('type=invite&access_token=token')).toBe(true);
    expect(isPasswordRecoveryLink('#type=signup')).toBe(false);
    expect(isPasswordRecoveryLink('')).toBe(false);
  });
});