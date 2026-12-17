import { t } from './i18n';
import { parseBackup, serializeBackup } from './vault';
import type { Account } from './types';

const header = {
  format: 'auri-remote', version: 1, kdf: 'PBKDF2-SHA256', iterations: 600000, cipher: 'AES-256-GCM',
} as const;
const encoder = new TextEncoder();
const additionalData = encoder.encode(JSON.stringify(header));
const maxCipherBytes = 1024 * 1024 + 16; // Local JSON limit plus GCM tag.
export const maxRemoteBytes = Math.ceil(maxCipherBytes / 3) * 4 + 512;

// Only fixed, local messages from this class may be shown by the remote panel.
export class BackupError extends Error {}

export function validatePassphrase(passphrase: string) {
  if (passphrase.length > 256 || passphrase.trim().length < 12 || !passphrase.isWellFormed()) {
    throw new BackupError(t('请使用 12 至 256 个字符的备份口令。', 'Use a backup passphrase of 12 to 256 characters.'));
  }
}

export function base64(bytes: Uint8Array): string {
  let text = '';
  for (let start = 0; start < bytes.length; start += 8192) {
    text += String.fromCharCode(...bytes.subarray(start, start + 8192));
  }
  return btoa(text);
}

function decode(value: unknown, max: number) {
  if (typeof value !== 'string' || value.length > Math.ceil(max / 3) * 4) throw new Error();
  const binary = atob(value);
  if (binary.length > max || btoa(binary) !== value) throw new Error();
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>, usage: 'encrypt' | 'decrypt') {
  const material = await crypto.subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: header.iterations },
    material, { name: 'AES-GCM', length: 256 }, false, [usage]);
}

export async function encryptBackup(accounts: Account[], passphrase: string): Promise<string> {
  validatePassphrase(passphrase);
  if (!accounts.length) throw new BackupError(t('还没有可备份的密钥。', 'There are no keys to back up.'));
  const plaintext = encoder.encode(serializeBackup(accounts));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt, 'encrypt');
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData }, key, plaintext);
  return JSON.stringify({ ...header, salt: base64(salt), iv: base64(iv), data: base64(new Uint8Array(data)) });
}

export async function decryptBackup(text: string, passphrase: string): Promise<Account[]> {
  validatePassphrase(passphrase);
  try {
    if (text.length > maxRemoteBytes) throw new Error();
    const value: unknown = JSON.parse(text);
    if (!value || typeof value !== 'object' || Array.isArray(value) || !('salt' in value) || !('iv' in value) || !('data' in value) ||
        Object.keys(value).length !== Object.keys(header).length + 3 ||
        !Object.entries(header).every(([key, expected]) => Reflect.get(value, key) === expected)) throw new Error();
    const salt = decode(value.salt, 16);
    const iv = decode(value.iv, 12);
    const data = decode(value.data, maxCipherBytes);
    if (salt.length !== 16 || iv.length !== 12 || data.length <= 16) throw new Error();
    const key = await deriveKey(passphrase, salt, 'decrypt');
    const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData }, key, data);
    const accounts = parseBackup(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!accounts.length) throw new Error();
    return accounts;
  } catch {
    throw new BackupError(t('备份口令不正确，或远端文件不是有效的 Auri 加密备份。未覆盖任何数据。', 'The passphrase is incorrect or the remote file is not a valid encrypted Auri backup. No data was overwritten.'));
  }
}
