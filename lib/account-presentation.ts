import { normalizeDomains } from './domains';
import { issuerIcon } from './site-icons';
import type { Account } from './types';

export function accountIcon(account: Pick<Account, 'issuer' | 'domains'>): string | null {
  if (!account.domains?.length) return issuerIcon(account.issuer);
  try {
    const domains = normalizeDomains(account.domains);
    // Matching rules stay untouched; ambiguous valid rules can use a curated visual fallback.
    return domains.length === 1 && !domains[0]!.startsWith('*.')
      ? `https://${domains[0]}/favicon.ico`
      : issuerIcon(account.issuer);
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
