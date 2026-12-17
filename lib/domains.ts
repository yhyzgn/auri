import { t } from './i18n';
import type { Account } from './types';

const invalidRule = () => new Error(t('域名规则无效；请填写域名或 *.example.com，不要包含网址、路径或端口。', 'Invalid website rule. Enter a domain or *.example.com without a protocol, path or port.'));

function normalizeHostname(value: string): string {
  if (/[\p{C}\s]/u.test(value.trim()) || /\p{C}/u.test(value)) throw invalidRule();
  const host = value.trim().toLowerCase().replace(/\.$/, '');
  // shortcut: IPv6 literals are unsupported; add bracket validation if IPv6 rules are needed.
  if (!host || host.length > 253 || !/^[\p{L}\p{N}\p{M}.-]+$/u.test(host) ||
      host.split('.').some(label => !/^[\p{L}\p{N}](?:[\p{L}\p{N}\p{M}-]*[\p{L}\p{N}\p{M}])?$/u.test(label))) {
    throw invalidRule();
  }
  // Prevalidation prevents URL from repairing syntax such as credentials, paths or escaped dots.
  const normalized = new URL(`https://${host}`).hostname;
  if (normalized.length > 253 || normalized.split('.').some(label =>
    label.length > 63 || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label))) throw invalidRule();
  // URL accepts abbreviated, octal and hexadecimal IPv4; only explicit canonical IPv4 is a rule.
  if (/^\d+\.\d+\.\d+\.\d+$/.test(normalized) && normalized !== host) throw invalidRule();
  return normalized;
}

export function normalizeDomains(value: unknown): string[] {
  if (!Array.isArray(value)) throw new Error(t('域名规则必须是最多 100 项的列表。', 'Use a list of up to 100 website rules.'));
  const length = value.length;
  if (!Number.isInteger(length) || length < 0 || length > 100) throw new Error(t('域名规则必须是最多 100 项的列表。', 'Use a list of up to 100 website rules.'));
  const domains = new Set<string>();
  for (let index = 0; index < length; index += 1) {
    if (!Object.hasOwn(value, index) || typeof value[index] !== 'string' || /\p{C}/u.test(value[index])) throw invalidRule();
    const rule = value[index].trim();
    if (/\s/u.test(rule)) throw invalidRule();
    const wildcard = rule.startsWith('*.');
    const host = normalizeHostname(wildcard ? rule.slice(2) : value[index]);
    if (wildcard && /^\d+\.\d+\.\d+\.\d+$/.test(host)) throw invalidRule();
    domains.add(wildcard ? `*.${host}` : host);
  }
  return [...domains];
}

export function parseDomainRules(text: string): string[] {
  if (!text.trim()) return [];
  return normalizeDomains(text.trim().split(/\r\n|[\n\r,]/).map(rule => rule.trim()));
}

export function matchesDomain(hostname: string, patterns: readonly string[]): boolean {
  try {
    const host = normalizeHostname(hostname);
    return normalizeDomains(patterns).some(pattern => pattern.startsWith('*.')
      ? host.endsWith(pattern.slice(1))
      : host === pattern);
  } catch {
    return false;
  }
}

export function matchesAccountDomain(hostname: string, account: Pick<Account, 'issuer' | 'domains'>): boolean {
  if (account.domains?.length) return matchesDomain(hostname, account.domains);
  try {
    const host = normalizeHostname(hostname);
    if (!host.includes('.') || /^\d+\.\d+\.\d+\.\d+$/.test(host)) return false;
    const labels = host.split('.');
    // shortcut: common two-level suffixes only; use a public-suffix parser if broader coverage is needed.
    const compoundSuffix = labels.length > 2 && ['com', 'net', 'org', 'edu', 'gov', 'co'].includes(labels.at(-2)!);
    const service = labels.at(compoundSuffix ? -3 : -2)!.replace(/-/g, '');
    const issuer = account.issuer.replace(/[^a-z0-9]/gi, '').toLowerCase();
    return !!service && issuer.includes(service);
  } catch {
    return false;
  }
}
