import { isSealed, seal, unseal, type Sealed } from './local-crypto';

const encoder = new TextEncoder();
const wrapSalt = new Uint8Array(32);
const wrapPrefix = 'auri-sync-keys-v1';
const identityPrefix = 'auri-sync-identity-v1:';

export class SyncKeyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SyncKeyError';
  }
}

export type Identity = {
  id: string;
  privateKey: CryptoKey;
  keyring: Sealed;
};

type Bytes = Uint8Array<ArrayBuffer>;
type Ring = Map<string, Bytes>;
type RawWrap = { recipient: string; owner: string; sender: string; iv: Bytes; data: Bytes };

function encode(bytes: Uint8Array): string {
  let text = '';
  for (let start = 0; start < bytes.length; start += 8192) {
    text += String.fromCharCode(...bytes.subarray(start, start + 8192));
  }
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decode(value: unknown, length: number): Bytes | null {
  if (typeof value !== 'string' || value.length !== Math.ceil(length * 4 / 3) || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
    const binary = atob(padded);
    if (binary.length !== length) return null;
    const bytes = new Uint8Array(length);
    for (let index = 0; index < length; index++) bytes[index] = binary.charCodeAt(index);
    return encode(bytes) === value ? bytes : null;
  } catch {
    return null;
  }
}

function idBytes(value: unknown): Bytes | null {
  const bytes = decode(value, 65);
  return bytes && bytes[0] === 4 ? bytes : null;
}

function isId(value: unknown): value is string {
  return idBytes(value) !== null;
}

function isPrivateKey(value: unknown): value is CryptoKey {
  return value instanceof CryptoKey && value.type === 'private' && !value.extractable &&
    value.algorithm.name === 'ECDH' && (value.algorithm as EcKeyAlgorithm).namedCurve === 'P-256' &&
    value.usages.includes('deriveBits');
}

function sameKey(left: Bytes, right: Bytes): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index++) {
    difference |= (left[index] ?? 0) ^ (right[index] ?? 0);
  }
  return difference === 0;
}

function serializeRing(ring: Ring): string {
  const keys: Record<string, string> = {};
  for (const id of [...ring.keys()].sort()) {
    const raw = ring.get(id);
    if (raw) keys[id] = encode(raw);
  }
  return JSON.stringify({ v: 1, keys });
}

async function readRing(identity: Identity): Promise<Ring> {
  let text: string;
  try {
    text = await unseal(identity.keyring, identityPrefix + identity.id);
  } catch {
    throw new SyncKeyError('无法解开本地同步密钥环。');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new SyncKeyError('本地同步密钥环格式无效。');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new SyncKeyError('本地同步密钥环格式无效。');
  const value = parsed as Record<string, unknown>;
  if (Object.keys(value).length !== 2 || value.v !== 1 || !value.keys || typeof value.keys !== 'object' || Array.isArray(value.keys)) {
    throw new SyncKeyError('本地同步密钥环格式无效。');
  }
  const ring: Ring = new Map();
  for (const [id, encoded] of Object.entries(value.keys as Record<string, unknown>)) {
    const raw = decode(encoded, 32);
    if (!isId(id) || !raw) throw new SyncKeyError('本地同步密钥环格式无效。');
    ring.set(id, raw);
  }
  if (!ring.has(identity.id)) throw new SyncKeyError('本地同步密钥环缺少本设备密钥。');
  return ring;
}

async function deriveWrapKey(
  privateKey: CryptoKey,
  publicKey: CryptoKey,
  sender: string,
  recipient: string,
  owner: string,
  usage: 'encrypt' | 'decrypt',
) {
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: publicKey }, privateKey, 256);
  const material = await crypto.subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
  const context = encoder.encode(`${wrapPrefix}\0${sender}\0${recipient}\0${owner}`);
  const usages: KeyUsage[] = [usage];
  const key = await crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: wrapSalt, info: context },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    usages,
  );
  return { key, context };
}

function parseEnvelope(value: unknown): { sender: string; iv: Bytes; data: Bytes } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new SyncKeyError('同步密钥信封无效。');
  const envelope = value as Record<string, unknown>;
  const keys = Object.keys(envelope);
  if (keys.length !== 4 || keys.some(key => key !== 'v' && key !== 'sender' && key !== 'iv' && key !== 'data')) {
    throw new SyncKeyError('同步密钥信封无效。');
  }
  const sender = envelope.sender;
  const iv = decode(envelope.iv, 12);
  const data = decode(envelope.data, 48);
  if (envelope.v !== 1 || !isId(sender) || !iv || !data) throw new SyncKeyError('同步密钥信封无效。');
  return { sender, iv, data };
}

function parseCloud(cloud: Record<string, unknown>): { registered: Set<string>; wraps: RawWrap[] } {
  const registered = new Set<string>();
  const wraps: RawWrap[] = [];
  for (const [key, value] of Object.entries(cloud)) {
    if (key.startsWith('ak:')) {
      const id = key.slice(3);
      if (!isId(id) || value !== true) throw new SyncKeyError('同步设备注册无效。');
      registered.add(id);
    } else if (key.startsWith('aw:')) {
      const parts = key.split(':');
      const recipient = parts[1];
      const owner = parts[2];
      if (parts.length !== 3 || parts[0] !== 'aw' || !isId(recipient) || !isId(owner)) {
        throw new SyncKeyError('同步密钥信封无效。');
      }
      const { sender, iv, data } = parseEnvelope(value);
      wraps.push({ recipient, owner, sender, iv, data });
    }
  }
  return { registered, wraps };
}

function validateIdentity(identity: Identity): void {
  if (!identity || typeof identity !== 'object' || !isId(identity.id) ||
      !isPrivateKey(identity.privateKey) || !isSealed(identity.keyring)) {
    throw new SyncKeyError('本地同步身份无效。');
  }
}

export async function createIdentity(): Promise<Identity> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']) as CryptoKeyPair;
  const id = encode(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)));
  const ring: Ring = new Map<string, Bytes>([[id, crypto.getRandomValues(new Uint8Array(32))]]);
  const keyring = await seal(serializeRing(ring), identityPrefix + id);
  return { id, privateKey: pair.privateKey, keyring };
}

export async function exchange(
  identity: Identity,
  cloud: Record<string, unknown>,
): Promise<{ identity: Identity; changes: Record<string, unknown>; keys: Map<string, CryptoKey> }> {
  validateIdentity(identity);
  if (!cloud || typeof cloud !== 'object' || Array.isArray(cloud)) throw new SyncKeyError('同步数据无效。');
  const self = identity.id;
  const { registered, wraps } = parseCloud(cloud);
  const known = new Set(registered);
  known.add(self);

  const publicKeys = new Map<string, CryptoKey>();
  async function publicKey(id: string): Promise<CryptoKey> {
    const cached = publicKeys.get(id);
    if (cached) return cached;
    const bytes = idBytes(id);
    if (!bytes) throw new SyncKeyError('同步设备标识无效。');
    let key: CryptoKey;
    try {
      key = await crypto.subtle.importKey('raw', bytes, { name: 'ECDH', namedCurve: 'P-256' }, true, []);
    } catch {
      throw new SyncKeyError('同步设备公钥无效。');
    }
    publicKeys.set(id, key);
    return key;
  }

  for (const id of known) await publicKey(id);

  const ring = await readRing(identity);
  let changed = false;
  const changes: Record<string, unknown> = {};
  if (!registered.has(self)) changes[`ak:${self}`] = true;

  for (const wrap of wraps) {
    if (!known.has(wrap.recipient) || !known.has(wrap.owner) || !known.has(wrap.sender)) {
      throw new SyncKeyError('同步密钥信封引用未知设备。');
    }
  }

  for (const wrap of wraps) {
    if (wrap.recipient !== self) continue;
    const { key, context } = await deriveWrapKey(
      identity.privateKey, await publicKey(wrap.sender), wrap.sender, self, wrap.owner, 'decrypt',
    );
    let raw: ArrayBuffer;
    try {
      raw = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: wrap.iv, additionalData: context }, key, wrap.data);
    } catch {
      throw new SyncKeyError('同步密钥信封校验失败。');
    }
    if (raw.byteLength !== 32) throw new SyncKeyError('同步密钥信封校验失败。');
    const keyBytes = new Uint8Array(raw);
    const existing = ring.get(wrap.owner);
    if (existing) {
      if (!sameKey(existing, keyBytes)) throw new SyncKeyError('同步密钥与已信任密钥不一致。');
    } else {
      ring.set(wrap.owner, keyBytes);
      changed = true;
    }
  }

  const wrapped = new Set(wraps.map(wrap => `${wrap.recipient}\0${wrap.owner}`));
  for (const recipient of known) {
    if (recipient === self) continue;
    const recipientPublic = await publicKey(recipient);
    for (const [owner, rawKey] of ring) {
      if (owner === recipient || !known.has(owner) || wrapped.has(`${recipient}\0${owner}`)) continue;
      const { key, context } = await deriveWrapKey(identity.privateKey, recipientPublic, self, recipient, owner, 'encrypt');
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: context }, key, rawKey);
      changes[`aw:${recipient}:${owner}`] = { v: 1, sender: self, iv: encode(iv), data: encode(new Uint8Array(data)) };
      wrapped.add(`${recipient}\0${owner}`);
    }
  }

  const keys = new Map<string, CryptoKey>();
  for (const [owner, raw] of ring) {
    keys.set(owner, await crypto.subtle.importKey('raw', raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']));
  }

  const nextIdentity = changed
    ? { ...identity, keyring: await seal(serializeRing(ring), identityPrefix + self) }
    : identity;
  return { identity: nextIdentity, changes, keys };
}
