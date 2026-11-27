import { normalizeDomains } from './domains';
import type { Account } from './types';

export function accountIcon(account: Pick<Account, 'issuer' | 'domains'>): string | null {
  if (!account.domains?.length) return null;
  try {
    const domains = normalizeDomains(account.domains);
    // Wildcards identify no single origin; multiple distinct rules are ambiguous.
    return domains.length === 1 && !domains[0]!.startsWith('*.')
      ? `https://${domains[0]}/favicon.ico`
      : null;
  } catch {
    return null;
  }
}

export function countdown(now: number, period: number) {
  const duration = period * 1000;
  const elapsed = now % duration;
  const remainingMs = duration - elapsed;
  return {
    remaining: Math.ceil(remainingMs / 1000),
    offset: elapsed / duration * 100,
    tone: remainingMs <= duration / 6 ? 'ending' : remainingMs <= duration / 3 ? 'warning' : 'normal',
  };
}
