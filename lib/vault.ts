import { t } from './i18n';
import { validateAccount } from './otp';
import type { Account } from './types';

const maxBytes = 1024 * 1024;
const encoder = new TextEncoder();

function hasFields(value: unknown, fields: string[]): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === fields.length && fields.every((field) => Object.hasOwn(value, field));
}

export function validateAccounts(value: unknown): Account[] {
  if (!Array.isArray(value) || value.length > 1000) throw new Error(t('密钥列表无效或超过 1000 个密钥。', 'Invalid key list or more than 1,000 keys.'));
  const ids = new Set<string>();
  const accounts = Array.from(value, (item: unknown) => {
    const account = validateAccount(item);
    if (ids.has(account.id)) throw new Error(t('保险库包含重复的密钥标识。', 'The backup contains duplicate key IDs.'));
    ids.add(account.id);
    return account;
  });
  if (encoder.encode(JSON.stringify({ format: 'auri-backup', version: 2, accounts })).length > maxBytes) {
    throw new Error('保险库备份不能超过 1 MiB。');
  }
  return accounts;
}

export function parseBackup(text: string): Account[] {
  if (typeof text !== 'string' || text.length > maxBytes || encoder.encode(text).length > maxBytes) {
    throw new Error('保险库备份不能超过 1 MiB。');
  }
  let value: unknown;
  try {
    value = JSON.parse(text) as unknown;
  } catch {
    throw new Error(t('备份不是有效的 JSON 文件。', 'The backup is not valid JSON.'));
  }
  if (!hasFields(value, ['format', 'version', 'accounts']) || value.format !== 'auri-backup' || value.version !== 2) {
    throw new Error(t('不支持的保险库备份格式。', 'Unsupported backup format.'));
  }
  return validateAccounts(value.accounts);
}

export function serializeBackup(accounts: Account[]): string {
  return JSON.stringify({ format: 'auri-backup', version: 2, accounts: validateAccounts(accounts) });
}
