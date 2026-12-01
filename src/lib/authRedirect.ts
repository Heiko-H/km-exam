export function getAuthRedirectUrl(origin: string, baseUrl: string): string {
  return new URL(baseUrl, origin).toString();
}

export function isPasswordRecoveryLink(hash: string): boolean {
  const parameters = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  const type = parameters.get('type');
  return type === 'recovery' || type === 'invite';
}