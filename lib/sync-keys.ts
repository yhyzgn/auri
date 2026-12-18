import { isSealed, seal, unseal, type Sealed } from './local-crypto';

const identityPrefix = 'auri-sync-identity-v1:';
type Bytes = Uint8Array<ArrayBuffer>;
export type Identity = { id: string; privateKey: CryptoKey; keyring: Sealed };

function encode(bytes: Uint8Array): string {
  let text = '';
  for (let start = 0; start < bytes.length; start += 8192) text += String.fromCharCode(...bytes.subarray(start, start + 8192));
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decode(value: unknown, length: number): Bytes | null {
  if (typeof value !== 'string' || value.length !== Math.ceil(length * 4 / 3) || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    const binary = atob(value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4));
    if (binary.length !== length) return null;
    const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
    return encode(bytes) === value ? bytes : null;
  } catch { return null; }
}

function isId(value: unknown): value is string {
  const bytes = decode(value, 65);
  return !!bytes && bytes[0] === 4;
}

function isPrivateKey(value: unknown): value is CryptoKey {
  return value instanceof CryptoKey && value.type === 'private' && !value.extractable &&
    value.algorithm.name === 'ECDH' && (value.algorithm as EcKeyAlgorithm).namedCurve === 'P-256' &&
    value.usages.includes('deriveBits');
}

async function readRing(identity: Identity): Promise<Map<string, Bytes>> {
  let parsed: unknown;
  try { parsed = JSON.parse(await unseal(identity.keyring, identityPrefix + identity.id)); }
  catch { throw new SyncKeyError('无法解开本地同步密钥环。'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new SyncKeyError('本地同步密钥环格式无效。');
  const value = parsed as Record<string, unknown>;
  if (Object.keys(value).length !== 2 || value.v !== 1 || !value.keys || typeof value.keys !== 'object' || Array.isArray(value.keys)) {
    throw new SyncKeyError('本地同步密钥环格式无效。');
  }
  const ring = new Map<string, Bytes>();
  for (const [id, encoded] of Object.entries(value.keys as Record<string, unknown>)) {
    const key = decode(encoded, 32);
    if (!isId(id) || !key) throw new SyncKeyError('本地同步密钥环格式无效。');
    ring.set(id, key);
  }
  if (!ring.has(identity.id)) throw new SyncKeyError('本地同步密钥环缺少本设备密钥。');
  return ring;
}

export class SyncKeyError extends Error {
  constructor(message: string) { super(message); this.name = 'SyncKeyError'; }
}

function validateIdentity(identity: Identity): void {
  if (!identity || !isId(identity.id) || !isPrivateKey(identity.privateKey) || !isSealed(identity.keyring)) {
    throw new SyncKeyError('本地同步身份无效。');
  }
}

export async function readLegacyKeys(identity: Identity): Promise<Map<string, CryptoKey>> {
  validateIdentity(identity);
  const ring = await readRing(identity);
  const keys = new Map<string, CryptoKey>();
  for (const [owner, raw] of ring) keys.set(owner, await crypto.subtle.importKey('raw', raw, { name: 'AES-GCM', length: 256 }, false, ['decrypt']));
  return keys;
}

export async function createIdentity(): Promise<Identity> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']) as CryptoKeyPair;
  const id = encode(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)));
  const key = crypto.getRandomValues(new Uint8Array(32));
  const keyring = await seal(JSON.stringify({ v: 1, keys: { [id]: encode(key) } }), identityPrefix + id);
  return { id, privateKey: pair.privateKey, keyring };
}
