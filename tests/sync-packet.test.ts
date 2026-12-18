import { expect, test } from 'bun:test';
import { checkCapacity, decodeLegacyPacket, decodePacket, encodePacket, readLegacyPacket, readPacket, splitPacket, SyncCapacityError } from '../lib/sync-packet';
import type { Contributions } from '../lib/sync-merge';

const doc: Contributions = { accounts: { '00000000-0000-4000-8000-000000000000': { clock: 3, account: null, origin: 'device', created: 1 } }, preferences: {} };

test('direct chunks contain readable JSON and require a complete, valid packet', () => {
  const packet = encodePacket(3, doc);
  const parts = splitPacket('device', packet);
  expect(parts['as:device:0']).toEqual([3, 1, JSON.stringify(doc)]);
  expect(decodePacket(readPacket(parts, 'device')!)).toEqual(doc);
  expect(() => readPacket({ ...parts, 'as:device:1': [3, 2, 'orphan'] }, 'device')).toThrow();
  expect(() => readPacket({ 'as:device:0': [3, 2, '{"accounts":'] }, 'device')).toThrow();
  expect(() => decodePacket({ version: 3, text: '{invalid' })).toThrow();
});

test('direct chunk framing handles UTF-8 by byte limit and rejects incomplete delivery', () => {
  const large: Contributions = { accounts: {}, preferences: {} };
  for (let index = 0; index < 380; index++) {
    large.accounts[`00000000-0000-4000-8000-${index.toString(16).padStart(12, '0')}`] = { clock: 3, account: null, origin: '设备', created: 1 };
  }
  const parts = splitPacket('device', encodePacket(3, large));
  expect(Object.keys(parts).length).toBeGreaterThan(1);
  checkCapacity({}, parts);
  expect(decodePacket(readPacket(parts, 'device')!)).toEqual(large);
  for (const missing of Object.keys(parts)) {
    const incomplete = { ...parts };
    delete incomplete[missing];
    expect(() => readPacket(incomplete, 'device')).toThrow('不完整');
  }
});

test('a smaller update ignores delayed trailing chunks from its older version', () => {
  const packet = encodePacket(4, doc);
  const cloud = { ...splitPacket('device', packet), 'as:device:1': [3, 2, 'old trailing data'] };
  expect(decodePacket(readPacket(cloud, 'device')!)).toEqual(doc);
});

test('legacy encrypted records can be read without changing their old cloud keys', async () => {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const version = 9;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const compressed = await new Response(new Blob([JSON.stringify(doc)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(`auri:sync:v1:device:${version}`) }, key, compressed);
  const bytes = new Uint8Array(12 + encrypted.byteLength);
  bytes.set(iv);
  bytes.set(new Uint8Array(encrypted), 12);
  const text = btoa(String.fromCharCode(...bytes));
  const cloud = { 'ad:device:0': [version, 1, text] };
  const original = structuredClone(cloud);
  expect(await decodeLegacyPacket('device', key, readLegacyPacket(cloud, 'device')!)).toEqual(doc);
  expect(cloud).toEqual(original);
  expect(() => readLegacyPacket({ 'ad:device:0': [version, 2, text] }, 'device')).toThrow('不完整');
});

test('capacity checks use byte-based per-item, item-count and total limits', () => {
  checkCapacity({}, { a: 'a'.repeat(8189) });
  expect(() => checkCapacity({}, { aa: 'a'.repeat(8189) })).toThrow(SyncCapacityError);
  expect(() => checkCapacity({}, { a: '字'.repeat(3000) })).toThrow(SyncCapacityError);
  const full = Object.fromEntries(Array.from({ length: 13 }, (_, index) => [String(index), 'a'.repeat(8000)]));
  expect(() => checkCapacity({}, full)).toThrow(SyncCapacityError);
  checkCapacity(full, { 1: 'short' });
  expect(() => checkCapacity(Object.fromEntries(Array.from({ length: 512 }, (_, i) => [String(i), true])), { more: true })).toThrow(SyncCapacityError);
});
