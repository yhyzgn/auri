import { afterEach, beforeEach, expect, test } from 'bun:test';
import { readPreferences, writePreferences } from '../lib/preferences';

const values = new Map<string, string>();
let original: PropertyDescriptor | undefined;
let unavailable = false;
beforeEach(() => {
  original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  values.clear();
  unavailable = false;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (unavailable) throw new Error('Storage unavailable');
      values.set(key, value);
    },
  } });
});
afterEach(() => {
  if (original) Object.defineProperty(globalThis, 'localStorage', original);
  else Reflect.deleteProperty(globalThis, 'localStorage');
});

test('persists disabled site filtering alongside explicit theme and compact layout', () => {
  writePreferences({ theme: 'dark', compact: true, autoFilter: false });
  expect(readPreferences()).toEqual({ theme: 'dark', compact: true, autoFilter: false });
  expect(values.size).toBe(1);
});

test('rejects corrupt settings rather than silently resetting user preferences', () => {
  values.set('auri-preferences', '{broken');
  expect(() => readPreferences()).toThrow('损坏');
  values.set('auri-preferences', JSON.stringify({ theme: 'dark', compact: 'false', autoFilter: true }));
  expect(() => readPreferences()).toThrow('无效');
});

test('failed or invalid settings writes do not destroy previously saved preferences', () => {
  const saved = { theme: 'light' as const, compact: false, autoFilter: false };
  writePreferences(saved);
  expect(() => writePreferences({ ...saved, theme: 'unknown' } as never)).toThrow('无效');
  expect(readPreferences()).toEqual(saved);
  unavailable = true;
  expect(() => writePreferences({ ...saved, compact: true })).toThrow('Storage unavailable');
  expect(readPreferences()).toEqual(saved);
});
