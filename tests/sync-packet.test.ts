import { expect, test } from 'bun:test';
import { checkCapacity, decodePacket, encodePacket, readPacket, splitPacket, SyncCapacityError } from '../lib/sync-packet';
import type { Contributions } from '../lib/sync-merge';

test('split sync documents require every chunk, correct device, version and key', async () => {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const doc: Contributions = { accounts: {}, preferences: {} };
  for (let i = 0; i < 380; ++i) {
    doc.accounts[crypto.randomUUID()] = { clock: 3, account: null, origin: 'device', created: 1 };
  }
  const packet = await encodePacket('device', key, 3, doc);
  const parts = splitPacket('device', packet);
  expect(Object.keys(parts).length).toBeGreaterThan(1);
  checkCapacity({}, parts);
  expect(await decodePacket('device', key, readPacket(parts, 'device')!)).toEqual(doc);
  await expect(decodePacket('other', key, packet)).rejects.toThrow();
  await expect(decodePacket('device', key, { ...packet, version: 4 })).rejects.toThrow();
  const other = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  await expect(decodePacket('device', other, packet)).rejects.toThrow();
  delete parts['ad:device:1'];
  expect(() => readPacket(parts, 'device')).toThrow('不完整');
});

test('accounts for storage key names, JSON encoding, total bytes and item count', () => {
  const fullItem = 'a'.repeat(8189);
  checkCapacity({}, { a: fullItem });
  expect(() => checkCapacity({}, { aa: fullItem })).toThrow(SyncCapacityError);
  expect(() => checkCapacity({}, { a: '字'.repeat(3000) })).toThrow(SyncCapacityError);
  const full = Object.fromEntries(Array.from({ length: 13 }, (_, index) => [String(index), 'a'.repeat(8000)]));
  expect(() => checkCapacity({}, full)).toThrow(SyncCapacityError);
  checkCapacity(full, { 1: 'short' });
  expect(() => checkCapacity(Object.fromEntries(Array.from({ length: 512 }, (_, i) => [i, true])), { more: true })).toThrow(SyncCapacityError);
});
