import { createAccount } from './otp';
import type { Account, Algorithm } from './types';

const algorithms: Record<string, Algorithm> = { SHA1: 'SHA-1', SHA256: 'SHA-256', SHA512: 'SHA-512' };
const parameters: Record<string, true> = { secret: true, issuer: true, algorithm: true, digits: true, period: true };

function parseUri(line: string): Account {
  if (!/^otpauth:\/\/totp\//i.test(line) || /[\s\u0000-\u001f\u007f]/.test(line) || /%(?![\da-f]{2})/i.test(line)) throw new Error();
  const url = new URL(line);
  if (url.protocol !== 'otpauth:' || url.hostname !== 'totp' || url.username || url.password || url.port || url.hash) throw new Error();
  // URLSearchParams tolerates malformed UTF-8; reject it before decoding parameters.
  decodeURIComponent(url.search.replace(/\+/g, '%20'));
  const seen = new Set<string>();
  for (const key of url.searchParams.keys()) {
    if (!Object.hasOwn(parameters, key) || seen.has(key)) throw new Error();
    seen.add(key);
  }
  const label = decodeURIComponent(url.pathname.slice(1));
  if (!label || label.includes('/') || label.split(':').length > 2) throw new Error();
  const colon = label.indexOf(':');
  const prefix = colon < 0 ? '' : label.slice(0, colon).trim();
  const accountLabel = (colon < 0 ? label : label.slice(colon + 1)).trim();
  if (!accountLabel) throw new Error();
  const suppliedIssuer = url.searchParams.get('issuer');
  if (suppliedIssuer !== null && (!suppliedIssuer.trim() || suppliedIssuer.includes(':'))) throw new Error();
  const issuer = suppliedIssuer?.trim() ?? (prefix || accountLabel);
  if (colon >= 0 && (!prefix || (suppliedIssuer !== null && prefix !== issuer))) throw new Error();
  const algorithm = url.searchParams.get('algorithm') ?? 'SHA1';
  const digits = url.searchParams.get('digits') ?? '6';
  const period = url.searchParams.get('period') ?? '30';
  if (!Object.hasOwn(algorithms, algorithm) || !/^(6|8)$/.test(digits) || !/^[1-9]\d{0,2}$/.test(period)) throw new Error();
  return createAccount({ issuer, label: accountLabel, secret: url.searchParams.get('secret') ?? '',
    algorithm: algorithms[algorithm]!, digits: Number(digits) as 6 | 8, period: Number(period) });
}

export function parseOtpText(text: string): Account[] {
  if (text.length > 1024 * 1024 || new TextEncoder().encode(text).length > 1024 * 1024) throw new Error('密钥文本文件不能超过 1 MiB。');
  const accounts: Account[] = [];
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/);
  for (const [index, raw] of lines.entries()) {
    const line = raw.trim();
    if (!line) continue;
    if (accounts.length >= 1000) throw new Error('密钥文本文件不能超过 1000 个密钥；未导入任何密钥。');
    try { accounts.push(parseUri(line)); }
    catch { throw new Error(`第 ${index + 1} 行不是受支持的 TOTP 密钥地址；未导入任何密钥。`); }
  }
  if (!accounts.length) throw new Error('密钥文本文件中没有 TOTP 地址。');
  return accounts;
}

export function mergeImportedAccounts(existing: Account[], imported: Account[]): { accounts: Account[]; added: number; skipped: number } {
  const identity = (account: Account) => `${account.secret}:${account.algorithm}:${account.digits}:${account.period}`;
  const seen = new Set(existing.map(identity));
  const accounts = [...existing];
  let added = 0, skipped = 0;
  for (const account of imported) {
    const key = identity(account);
    if (seen.has(key)) { skipped += 1; continue; }
    if (accounts.length >= 1000) throw new Error('保险库不能超过 1000 个密钥；未导入任何密钥。');
    seen.add(key);
    accounts.push(account);
    added += 1;
  }
  return { accounts, added, skipped };
}
