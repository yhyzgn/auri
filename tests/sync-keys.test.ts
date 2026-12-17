import { expect, test } from 'bun:test';
import { unseal } from '../lib/local-crypto';
import { createIdentity, exchange, SyncKeyError, type Identity } from '../lib/sync-keys';

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const identityPrefix = 'auri-sync-identity-v1:';
const wrapPrefix = 'auri-sync-keys-v1';
const wrapSalt = new Uint8Array(32);

type Cloud = Record<string, unknown>;
type Envelope = { v: number; sender: string; iv: string; data: string };

async function step(identity: Identity, cloud: Cloud) {
  const result = await exchange(identity, cloud);
  Object.assign(cloud, result.changes);
  return result;
}

async function pair() {
  const cloud: Cloud = {};
  let a = await createIdentity();
  let b = await createIdentity();
  let result = await step(a, cloud);
  a = result.identity;
  result = await step(b, cloud);
  b = result.identity;
  result = await step(a, cloud);
  a = result.identity;
  result = await step(b, cloud);
  b = result.identity;
  return { cloud, a, b };
}

async function ringKeys(identity: Identity): Promise<Record<string, string>> {
  const parsed = JSON.parse(await unseal(identity.keyring, identityPrefix + identity.id)) as { keys: Record<string, string> };
  return parsed.keys;
}

async function encryptWith(key: CryptoKey, text: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(text));
  return { iv, data };
}

async function decryptWith(key: CryptoKey, iv: Uint8Array<ArrayBuffer>, data: ArrayBuffer) {
  return decoder.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data));
}

async function forgeEnvelope(sender: Identity, recipient: string, owner: string, rawKey: Uint8Array<ArrayBuffer>): Promise<Envelope> {
  const recipientPublic = await crypto.subtle.importKey(
    'raw', Buffer.from(recipient, 'base64url'), { name: 'ECDH', namedCurve: 'P-256' }, true, [],
  );
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: recipientPublic }, sender.privateKey, 256);
  const material = await crypto.subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
  const context = encoder.encode(`${wrapPrefix}\0${sender.id}\0${recipient}\0${owner}`);
  const key = await crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: wrapSalt, info: context },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt'],
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: context }, key, rawKey);
  return {
    v: 1,
    sender: sender.id,
    iv: Buffer.from(iv).toString('base64url'),
    data: Buffer.from(new Uint8Array(data)).toString('base64url'),
  };
}

test('devices create non-exportable identities and converge without redundant updates', async () => {
  const cloud: Cloud = {};
  let a = await createIdentity();
  let b = await createIdentity();
  expect(a.id).not.toBe(b.id);
  expect(a.id).toMatch(/^[A-Za-z0-9_-]{87}$/);
  expect(a.privateKey.extractable).toBe(false);
  expect(a.privateKey.algorithm).toMatchObject({ name: 'ECDH', namedCurve: 'P-256' });
  await expect(crypto.subtle.exportKey('pkcs8', a.privateKey)).rejects.toThrow();

  const clone = structuredClone(a);
  expect(clone.privateKey.extractable).toBe(false);
  expect(await unseal(clone.keyring, identityPrefix + a.id)).toBe(await unseal(a.keyring, identityPrefix + a.id));

  let result = await step(a, cloud);
  a = result.identity;
  expect(result.changes).toEqual({ [`ak:${a.id}`]: true });
  expect(cloud[`ak:${a.id}`]).toBe(true);
  expect([...result.keys.keys()]).toEqual([a.id]);
  expect(result.keys.get(a.id)?.algorithm).toMatchObject({ name: 'AES-GCM', length: 256 });

  result = await step(b, cloud);
  b = result.identity;
  expect(Object.keys(result.changes).sort()).toEqual([`ak:${b.id}`, `aw:${a.id}:${b.id}`].sort());
  expect([...result.keys.keys()]).toEqual([b.id]);

  result = await step(a, cloud);
  a = result.identity;
  expect(Object.keys(result.changes)).toEqual([`aw:${b.id}:${a.id}`]);
  expect(result.changes[`aw:${b.id}:${a.id}`]).toMatchObject({ v: 1, sender: a.id });
  expect([...result.keys.keys()].sort()).toEqual([a.id, b.id].sort());
  const aKeys = result.keys;

  result = await step(b, cloud);
  b = result.identity;
  expect(result.changes).toEqual({});
  expect([...result.keys.keys()].sort()).toEqual([a.id, b.id].sort());
  const bKeys = result.keys;

  for (const owner of [a.id, b.id]) {
    const sealed = await encryptWith(bKeys.get(owner)!, 'synthetic vault');
    expect(await decryptWith(aKeys.get(owner)!, sealed.iv, sealed.data)).toBe('synthetic vault');
    const reverse = await encryptWith(aKeys.get(owner)!, 'synthetic vault');
    expect(await decryptWith(bKeys.get(owner)!, reverse.iv, reverse.data)).toBe('synthetic vault');
  }

  const prior = a;
  result = await step(a, cloud);
  expect(result.changes).toEqual({});
  expect(result.identity).toBe(prior);
  expect(Object.keys(cloud).filter(key => key.startsWith('aw:')).length).toBe(2);
});

test('a late third device joins and online devices forward keys when the owner is offline', async () => {
  const { cloud, a: initialA, b: initialB } = await pair();
  let a = initialA;
  let b = initialB;
  let c = await createIdentity();

  let result = await step(c, cloud);
  c = result.identity;
  expect(Object.keys(result.changes).sort()).toEqual(
    [`ak:${c.id}`, `aw:${a.id}:${c.id}`, `aw:${b.id}:${c.id}`].sort(),
  );
  expect([...result.keys.keys()]).toEqual([c.id]);

  // B stays offline. A introduces A's key and forwards B's already-learned key.
  result = await step(a, cloud);
  a = result.identity;
  expect([...result.keys.keys()].sort()).toEqual([a.id, b.id, c.id].sort());
  expect(Object.keys(result.changes).sort()).toEqual([`aw:${c.id}:${a.id}`, `aw:${c.id}:${b.id}`].sort());
  expect(result.changes[`aw:${c.id}:${a.id}`]).toMatchObject({ sender: a.id });
  expect(result.changes[`aw:${c.id}:${b.id}`]).toMatchObject({ sender: a.id });

  result = await step(c, cloud);
  c = result.identity;
  expect([...result.keys.keys()].sort()).toEqual([a.id, b.id, c.id].sort());
  expect(result.changes).toEqual({});

  result = await step(b, cloud);
  b = result.identity;
  expect([...result.keys.keys()].sort()).toEqual([a.id, b.id, c.id].sort());
  expect(result.changes).toEqual({});

  for (const [identity, expected] of [[a, a], [b, b], [c, c]] as const) {
    const stable = await step(identity, cloud);
    expect(stable.changes).toEqual({});
    expect(stable.identity).toBe(expected);
  }
  expect(Object.keys(cloud).filter(key => key.startsWith('aw:')).length).toBe(6);
  for (const [key, value] of Object.entries(cloud)) {
    expect(encoder.encode(`${key}:${JSON.stringify(value)}`).byteLength).toBeLessThan(8192);
  }
});

test('tampering, context swaps, and malformed sync entries are rejected', async () => {
  const { cloud, a, b } = await pair();
  const target = `aw:${b.id}:${a.id}`;
  const original = structuredClone(cloud[target]) as Envelope;
  const flippedData = (original.data[0] === 'A' ? 'B' : 'A') + original.data.slice(1);

  await expect(exchange(b, { ...cloud, [target]: { ...original, data: flippedData } })).rejects.toThrow(SyncKeyError);

  const swappedOwner = { ...cloud };
  delete swappedOwner[target];
  swappedOwner[`aw:${b.id}:${b.id}`] = original;
  await expect(exchange(b, swappedOwner)).rejects.toThrow(SyncKeyError);

  const swappedRecipient = { ...cloud };
  delete swappedRecipient[target];
  swappedRecipient[`aw:${a.id}:${a.id}`] = original;
  await expect(exchange(a, swappedRecipient)).rejects.toThrow(SyncKeyError);

  const swappedSender = { ...cloud, [target]: { ...original, sender: b.id } };
  await expect(exchange(b, swappedSender)).rejects.toThrow(SyncKeyError);

  const stranger = await createIdentity();
  await expect(exchange(b, { ...cloud, [target]: { ...original, sender: stranger.id } })).rejects.toThrow(SyncKeyError);
  await expect(exchange(b, { ...cloud, [`aw:${stranger.id}:${a.id}`]: original })).rejects.toThrow(SyncKeyError);

  const malformed: Cloud[] = [
    { ...cloud, [`ak:${b.id}`]: false },
    { ...cloud, 'ak:not-an-id': true },
    { ...cloud, [target]: { ...original, v: 2 } },
    { ...cloud, [target]: { ...original, extra: true } },
    { ...cloud, [target]: { ...original, iv: 'AAAA' } },
    { ...cloud, [target]: { ...original, data: 'A'.repeat(100000) } },
    { ...cloud, [target]: { ...original, sender: 'not-an-id' } },
    { ...cloud, [`aw:${b.id}:not-an-id`]: original },
    { ...cloud, [`aw:${b.id}:${a.id}:extra`]: original },
    { ...cloud, [target]: null },
  ];
  for (const tampered of malformed) {
    await expect(exchange(b, tampered)).rejects.toThrow(SyncKeyError);
  }

  await expect(exchange({ ...b, id: a.id }, cloud)).rejects.toThrow(SyncKeyError);
  await expect(exchange({ ...b, keyring: a.keyring }, cloud)).rejects.toThrow(SyncKeyError);
});

test('existing trusted keys cannot be silently replaced by another valid wrap', async () => {
  const { cloud, a, b } = await pair();
  const cleanCloud = structuredClone(cloud);
  const c = await createIdentity();
  cloud[`ak:${c.id}`] = true;
  const forged = await forgeEnvelope(c, b.id, a.id, crypto.getRandomValues(new Uint8Array(32)));
  const tampered = { ...cloud, [`aw:${b.id}:${a.id}`]: forged };
  await expect(exchange(b, tampered)).rejects.toThrow('不一致');

  const aKeys = (await exchange(a, cleanCloud)).keys;
  const bKeys = (await exchange(b, cleanCloud)).keys;
  const sealed = await encryptWith(aKeys.get(a.id)!, 'still trusted');
  expect(await decryptWith(bKeys.get(a.id)!, sealed.iv, sealed.data)).toBe('still trusted');
});

test('content keys and private keys never appear in plaintext in cloud or persisted identity', async () => {
  const { cloud, a, b } = await pair();
  const aRing = await ringKeys(a);
  const bRing = await ringKeys(b);
  expect(Object.keys(aRing).sort()).toEqual([a.id, b.id].sort());
  expect(aRing[a.id]).toBe(bRing[a.id]);
  expect(aRing[b.id]).toBe(bRing[b.id]);

  const serializedCloud = JSON.stringify(cloud);
  const serializedIdentity = JSON.stringify(a);
  const cloneRing = await ringKeys(structuredClone(a));
  expect(cloneRing).toEqual(aRing);
  for (const raw of Object.values(aRing)) {
    expect(raw.length).toBe(43);
    const bytes = Buffer.from(raw, 'base64url');
    for (const secret of [raw, bytes.toString('base64'), bytes.toString('hex')]) {
      expect(serializedCloud).not.toContain(secret);
      expect(serializedIdentity).not.toContain(secret);
    }
  }
  await expect(crypto.subtle.exportKey('pkcs8', a.privateKey)).rejects.toThrow();
  expect(a.keyring.data.byteLength).toBeGreaterThan(32);
});
