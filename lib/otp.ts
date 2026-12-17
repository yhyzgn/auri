import { t } from './i18n';
import { normalizeDomains } from './domains';
import type { Account, AccountInput } from './types';

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const accountFields = ['id', 'issuer', 'label', 'secret', 'algorithm', 'digits', 'period'];

export function normalizeSecret(secret: string): string {
  if (typeof secret !== 'string' || secret.length > 1024) {
    throw new Error(t('密钥必须是最多 1024 个字符的 Base32 文本。', 'Enter a Base32 key of up to 1,024 characters.'));
  }
  const normalized = secret.replace(/[ \t\r\n]/g, '');
  if (!/^[A-Za-z2-7]+={0,6}$/.test(normalized)) throw new Error(t('密钥不是有效的 Base32 文本。', 'Enter a valid Base32 key.'));
  const unpadded = normalized.replace(/=+$/, '').toUpperCase();
  const remainder = unpadded.length % 8;
  if (![0, 2, 4, 5, 7].includes(remainder) ||
      (normalized.length !== unpadded.length &&
        (normalized.length % 8 !== 0 || normalized.length - unpadded.length !== (8 - remainder) % 8))) {
    throw new Error(t('Base32 密钥的长度或填充不正确。', 'Invalid Base32 key length or padding.'));
  }
  const unusedBits = (unpadded.length * 5) % 8;
  if ((alphabet.indexOf(unpadded.at(-1)!) & ((1 << unusedBits) - 1)) !== 0) {
    throw new Error(t('Base32 密钥包含无效的尾部位。', 'The Base32 key has invalid trailing bits.'));
  }
  return unpadded;
}

export function validateAccount(account: unknown): Account {
  if (!account || typeof account !== 'object' || Array.isArray(account) ||
      Reflect.ownKeys(account).length !== accountFields.length + (Object.hasOwn(account, 'domains') ? 1 : 0) ||
      !accountFields.every((field) => Object.hasOwn(account, field))) {
    throw new Error(t('密钥数据格式不正确。', 'Invalid key data.'));
  }
  const value = account as Record<string, unknown>;
  if (typeof value.id !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value.id) ||
      typeof value.issuer !== 'string' || !value.issuer.trim() || value.issuer.length > 200 ||
      typeof value.label !== 'string' || (value.label !== '' && !value.label.trim()) || value.label.length > 200 ||
      (value.algorithm !== 'SHA-1' && value.algorithm !== 'SHA-256' && value.algorithm !== 'SHA-512') ||
      (value.digits !== 6 && value.digits !== 8) ||
      typeof value.period !== 'number' || !Number.isInteger(value.period) || value.period < 1 || value.period > 300) {
    throw new Error(t('密钥名称、标识或验证码参数不受支持。', 'Unsupported key name, ID or verification code settings.'));
  }
  return {
    id: value.id, issuer: value.issuer, label: value.label,
    secret: normalizeSecret(value.secret as string), algorithm: value.algorithm,
    digits: value.digits, period: value.period,
    ...(Object.hasOwn(value, 'domains') ? { domains: normalizeDomains(value.domains) } : {}),
  };
}

export function createAccount(input: AccountInput): Account {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Reflect.ownKeys(input).length !== accountFields.length - 1 + (Object.hasOwn(input, 'domains') ? 1 : 0) ||
      !accountFields.slice(1).every((field) => Object.hasOwn(input, field))) {
    throw new Error(t('新密钥数据格式不正确。', 'Invalid data for the new key.'));
  }
  return validateAccount({ ...input, id: crypto.randomUUID() });
}

export async function generateTotp(account: Account, timeMs = Date.now()): Promise<string> {
  const valid = validateAccount(account);
  if (!Number.isSafeInteger(timeMs) || timeMs < 0) throw new Error(t('生成验证码的时间无效。', 'Invalid time for generating a verification code.'));
  const secret = new Uint8Array(Math.floor(valid.secret.length * 5 / 8));
  let value = 0, bits = 0, index = 0;
  for (const char of valid.secret) {
    value = (value << 5) | alphabet.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      secret[index++] = (value >>> bits) & 255;
    }
  }
  const counter = new Uint8Array(8);
  new DataView(counter.buffer).setBigUint64(0, BigInt(Math.floor(timeMs / 1000 / valid.period)));
  try {
    const key = await crypto.subtle.importKey('raw', secret,
      { name: 'HMAC', hash: valid.algorithm }, false, ['sign']);
    const digest = new Uint8Array(await crypto.subtle.sign('HMAC', key, counter));
    const offset = digest[digest.length - 1]! & 15;
    const binary = new DataView(digest.buffer).getUint32(offset) & 0x7fffffff;
    return (binary % (10 ** valid.digits)).toString().padStart(valid.digits, '0');
  } finally {
    secret.fill(0);
  }
}
