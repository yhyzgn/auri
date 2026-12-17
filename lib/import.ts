import { t } from './i18n';
import { createAccount } from './otp';
import type { Account, Algorithm } from './types';
import { parseBackup, validateAccounts } from './vault';

const maxBytes = 1024 * 1024;
const encoder = new TextEncoder();

const algorithms: Record<string, Algorithm> = { SHA1: 'SHA-1', SHA256: 'SHA-256', SHA512: 'SHA-512' };
const parameters: Record<string, true> = { secret: true, issuer: true, algorithm: true, digits: true, period: true };

function parseUri(line: string): Account {
  // Reject extra path segments before URL can normalize them. Encoded slashes are label data.
  if (!/^otpauth:\/\/totp\/[^/?#]+\?/i.test(line) || /[#\s\u0000-\u001f\u007f]/.test(line) || /%(?![\da-f]{2})/i.test(line)) throw new Error();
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
  if (!label || label.split(':').length > 2) throw new Error();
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

export function parseImportFile(text: string): Account[] {
  if (typeof text !== 'string' || text.length > maxBytes) throw new Error(t('导入文件不能超过 1 MiB。', 'The import file cannot exceed 1 MiB.'));
  if (!/^\s*\{/.test(text)) return parseOtpText(text);
  if (!text.startsWith('\uFEFF')) return parseBackup(text);
  if (encoder.encode(text).length > maxBytes) throw new Error(t('导入文件不能超过 1 MiB。', 'The import file cannot exceed 1 MiB.'));
  return parseBackup(text.slice(1));
}

export function parseOtpText(text: string): Account[] {
  if (text.length > maxBytes || encoder.encode(text).length > maxBytes) throw new Error(t('密钥文本文件不能超过 1 MiB。', 'The text file cannot exceed 1 MiB.'));
  const accounts: Account[] = [];
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/);
  for (const [index, raw] of lines.entries()) {
    const line = raw.trim();
    if (!line) continue;
    if (accounts.length >= 1000) throw new Error(t('密钥文本文件不能超过 1000 个密钥；未导入任何密钥。', 'The text file exceeds the limit of 1,000 keys. No keys were imported.'));
    try { accounts.push(parseUri(line)); }
    catch { throw new Error(t(`第 ${index + 1} 行不是受支持的 TOTP 密钥地址；未导入任何密钥。`, `Line ${index + 1} is not a supported TOTP URI. No keys were imported.`)); }
  }
  if (!accounts.length) throw new Error(t('密钥文本文件中没有 TOTP 地址。', 'The text file contains no TOTP URIs.'));
  return accounts;
}

function encodeName(name: string, index: number): string {
  // The Key URI format treats even a percent-encoded colon as the issuer separator.
  if (name.includes(':') || /[\uD800-\uDFFF]/u.test(name)) {
    throw new Error(t(`第 ${index + 1} 个密钥的名称或备注含有冒号或无效字符，无法导出 TXT。请改用 JSON 备份。`, `The name or note for key ${index + 1} contains a colon or an invalid character. Export as JSON instead.`));
  }
  return encodeURIComponent(name);
}

export function serializeOtpText(accounts: Account[]): string {
  const valid = validateAccounts(accounts);
  if (!valid.length) throw new Error(t('没有可导出的 TOTP 密钥。', 'There are no TOTP keys to export.'));
  const lines: string[] = [];
  let bytes = 0;
  for (const [index, account] of valid.entries()) {
    const issuer = encodeName(account.issuer, index);
    const label = account.label ? encodeName(account.label, index) : issuer;
    const algorithm = account.algorithm.replace('-', '');
    const line = `otpauth://totp/${issuer}:${label}?secret=${account.secret}&issuer=${issuer}` +
      `&algorithm=${algorithm}&digits=${account.digits}&period=${account.period}`;
    // Percent-encoded URIs are ASCII. Count the LF separating successive entries too.
    bytes += line.length + (index ? 1 : 0);
    if (bytes > maxBytes) throw new Error(t('导出的密钥文本文件不能超过 1 MiB。请改用 JSON 备份。', 'The TXT export exceeds 1 MiB. Export as JSON instead.'));
    lines.push(line);
  }
  return lines.join('\n');
}

export function mergeImportedAccounts(existing: Account[], imported: Account[]): { accounts: Account[]; added: number; skipped: number } {
  const identity = (account: Account) => `${account.secret}:${account.algorithm}:${account.digits}:${account.period}`;
  const seen = new Set(existing.map(identity));
  const ids = new Set(existing.map(account => account.id));
  const accounts = [...existing];
  let added = 0, skipped = 0;
  for (const account of imported) {
    const key = identity(account);
    if (seen.has(key)) { skipped += 1; continue; }
    if (accounts.length >= 1000) throw new Error(t('保险库不能超过 1000 个密钥；未导入任何密钥。', 'Auri can store up to 1,000 keys. No keys were imported.'));
    seen.add(key);
    let id = account.id;
    while (ids.has(id)) id = crypto.randomUUID();
    ids.add(id);
    accounts.push(id === account.id ? account : { ...account, id });
    added += 1;
  }
  if (added) validateAccounts(accounts);
  return { accounts, added, skipped };
}
