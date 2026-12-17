import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { readPreferences, writePreferences } from '../lib/preferences';

let original: PropertyDescriptor | undefined;
let legacy: string | null;
beforeEach(async () => {
  original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  legacy = null;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => key === 'auri-preferences' ? legacy : null,
    removeItem: () => { legacy = null; },
  } });
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase('auri');
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
});
afterEach(() => {
  if (original) Object.defineProperty(globalThis, 'localStorage', original);
  else Reflect.deleteProperty(globalThis, 'localStorage');
});

test('migrates existing preferences and keeps future changes available without localStorage', async () => {
  const saved = { theme: 'dark' as const, compact: true, autoFilter: false };
  legacy = JSON.stringify(saved);
  expect(await readPreferences()).toEqual(saved);
  expect(legacy).toBeNull();
  Reflect.deleteProperty(globalThis, 'localStorage');
  expect(await readPreferences()).toEqual(saved);
  await writePreferences({ ...saved, compact: false });
  expect(await readPreferences()).toEqual({ ...saved, compact: false });
});

test('rejects corrupt settings without removing the original record', async () => {
  legacy = '{broken';
  await expect(readPreferences()).rejects.toThrow('损坏');
  expect(legacy).toBe('{broken');
  legacy = JSON.stringify({ theme: 'dark', compact: 'false', autoFilter: true });
  await expect(readPreferences()).rejects.toThrow('无效');
});

test('invalid writes do not destroy previously saved preferences', async () => {
  const saved = { theme: 'light' as const, compact: false, autoFilter: false };
  await writePreferences(saved);
  await expect(writePreferences({ ...saved, theme: 'unknown' } as never)).rejects.toThrow('无效');
  expect(await readPreferences()).toEqual(saved);
});
