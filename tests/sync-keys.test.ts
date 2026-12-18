import { expect, test } from 'bun:test';
import { unseal, seal } from '../lib/local-crypto';
import { createIdentity, readLegacyKeys } from '../lib/sync-keys';

test('new sync identity keeps a locally sealed legacy keyring and publishes no exchange material', async () => {
  const identity = await createIdentity();
  expect(identity.privateKey.extractable).toBe(false);
  expect(identity.privateKey.algorithm).toMatchObject({ name: 'ECDH', namedCurve: 'P-256' });
  await expect(crypto.subtle.exportKey('pkcs8', identity.privateKey)).rejects.toThrow();
  const ringText = await unseal(identity.keyring, `auri-sync-identity-v1:${identity.id}`);
  const ring = JSON.parse(ringText);
  expect(Object.keys(ring.keys)).toEqual([identity.id]);
  expect((await readLegacyKeys(identity)).has(identity.id)).toBe(true);
  expect(ringText).not.toContain(identity.privateKey.toString());
});

test('known legacy content keys remain readable from the encrypted local keyring', async () => {
  const identity = await createIdentity();
  const second = await createIdentity();
  const key = crypto.getRandomValues(new Uint8Array(32));
  const ring = JSON.parse(await unseal(identity.keyring, `auri-sync-identity-v1:${identity.id}`));
  ring.keys[second.id] = btoa(String.fromCharCode(...key)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const updated = { ...identity, keyring: await seal(JSON.stringify(ring), `auri-sync-identity-v1:${identity.id}`) };
  const keys = await readLegacyKeys(updated);
  expect(keys.has(identity.id)).toBe(true);
  const plaintext = new TextEncoder().encode('old contribution');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encryptKey = await crypto.subtle.importKey('raw', key, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, encryptKey, plaintext);
  expect(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, keys.get(second.id)!, encrypted))).toBe('old contribution');
});
