import 'fake-indexeddb/auto';
import { beforeEach, expect, test } from 'bun:test';
import { readVault, recoverVault, writeVault } from '../lib/storage';
import { createAccount } from '../lib/otp';
import { parseBackup, serializeBackup } from '../lib/vault';

const account = createAccount({ issuer: 'Synthetic', label: 'Fixture',
  secret: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', algorithm: 'SHA-1', digits: 6, period: 30 });
const accounts = [account];
const legacy = { revision: 'legacy-revision', envelope: {
  format: 'auri-vault', version: 1,
  kdf: { name: 'PBKDF2-SHA256', iterations: 600000, salt: 'synthetic-salt' },
  cipher: { name: 'AES-GCM', iv: 'synthetic-iv', data: 'synthetic-ciphertext' },
} };

async function rawRecord(key: string, ...value: unknown[]): Promise<unknown> {
  const opened = Promise.withResolvers<IDBDatabase>();
  const request = indexedDB.open('auri', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('vault');
  request.onsuccess = () => opened.resolve(request.result);
  request.onerror = () => opened.reject(request.error);
  const database = await opened.promise;
  const transaction = database.transaction('vault', value.length ? 'readwrite' : 'readonly');
  const store = transaction.objectStore('vault');
  const operation = value.length ? store.put(value[0], key) : store.get(key);
  const completed = Promise.withResolvers<unknown>();
  transaction.oncomplete = () => { database.close(); completed.resolve(operation.result); };
  transaction.onabort = () => { database.close(); completed.reject(transaction.error); };
  return completed.promise;
}

beforeEach(async () => {
  const { promise, resolve, reject } = Promise.withResolvers<void>();
  const request = indexedDB.deleteDatabase('auri');
  request.onsuccess = () => resolve();
  request.onerror = () => reject(request.error);
  await promise;
});

test('persists versioned plaintext accounts across separate reads', async () => {
  expect(await readVault()).toBeNull();
  const record = await writeVault(accounts, null);
  expect(record).toEqual({ format: 'auri-local', version: 2, revision: expect.any(String), accounts });
  expect(await readVault()).toEqual(record);
  const next = await writeVault([], record.revision);
  expect(next.revision).not.toBe(record.revision);
  expect(await readVault()).toEqual(next);
});

test('preserves empty and old nonempty notes through IDB reads and backup restore', async () => {
  const withoutNote = { ...account, id: crypto.randomUUID(), label: '' };
  const original = [account, withoutNote];
  const record = await writeVault(original, null);
  const reloaded = await readVault();
  expect(reloaded).toEqual({ ...record, accounts: original });
  if (!reloaded || !('accounts' in reloaded)) throw new Error('Expected a plaintext vault');
  const restored = parseBackup(serializeBackup(reloaded.accounts));
  expect(restored).toEqual(original);
  const next = await writeVault(restored, record.revision);
  expect(await readVault()).toEqual({ ...next, accounts: original });
});

test('rejects stale writes rather than overwriting another popup', async () => {
  const record = await writeVault(accounts, null);
  const current = await writeVault([], record.revision);
  await expect(writeVault(accounts, record.revision)).rejects.toThrow('已在其他窗口更改');
  expect(await readVault()).toEqual(current);
});

test('allows only one simultaneous first writer', async () => {
  const outcomes = await Promise.allSettled([writeVault(accounts, null), writeVault(accounts, null)]);
  expect(outcomes.filter(result => result.status === 'fulfilled')).toHaveLength(1);
  expect(outcomes.filter(result => result.status === 'rejected')).toHaveLength(1);
  expect(await readVault()).toMatchObject({ accounts });
});

test.each([null, {}, { revision: null, envelope: legacy.envelope }, { revision: 42 },
  { revision: 'bad', envelope: null }, { revision: 'bad', envelope: [] },
  { format: 'auri-local', version: 1, revision: 'bad', accounts: [] },
  { format: 'auri-local', version: 2, revision: 'bad', accounts: [account, account] },
  { format: 'auri-local', version: 2, revision: 'bad', accounts: [], extra: true },
])('preserves malformed records and permits only one recovery: %j', async (corrupt) => {
  await rawRecord('primary', corrupt);
  await expect(readVault()).rejects.toThrow('保险库记录损坏');
  await expect(writeVault(accounts, null)).rejects.toThrow('保险库记录损坏');
  expect(await rawRecord('primary')).toEqual(corrupt);
  const outcomes = await Promise.allSettled([recoverVault(accounts), recoverVault(accounts)]);
  const successes = outcomes.filter(result => result.status === 'fulfilled');
  expect(successes).toHaveLength(1);
  expect(outcomes.filter(result => result.status === 'rejected')).toHaveLength(1);
  expect(await readVault()).toEqual(successes[0]!.value);
});

test('recovery cannot replace an absent, healthy or legacy vault', async () => {
  await expect(recoverVault(accounts)).rejects.toThrow('未覆盖任何数据');
  const record = await writeVault(accounts, null);
  await expect(recoverVault([])).rejects.toThrow('未覆盖任何数据');
  expect(await readVault()).toEqual(record);
  await rawRecord('primary', legacy);
  await expect(recoverVault(accounts)).rejects.toThrow('未覆盖任何数据');
  expect(await readVault()).toEqual(legacy);
});

test('reads legacy data untouched and atomically archives it before explicit CAS replacement', async () => {
  await rawRecord('primary', legacy);
  expect(await readVault()).toEqual(legacy);
  expect(await rawRecord('primary')).toEqual(legacy);
  expect(await rawRecord(`legacy-backup:${legacy.revision}`)).toBeUndefined();
  await expect(writeVault(accounts, null)).rejects.toThrow('已在其他窗口更改');
  expect(await rawRecord(`legacy-backup:${legacy.revision}`)).toBeUndefined();
  const record = await writeVault(accounts, legacy.revision);
  expect(await readVault()).toEqual(record);
  expect(await rawRecord(`legacy-backup:${legacy.revision}`)).toEqual(legacy);
  await writeVault([], record.revision);
  expect(await rawRecord(`legacy-backup:${legacy.revision}`)).toEqual(legacy);
});

test('an archive failure aborts replacement and retains both previous records', async () => {
  await rawRecord('primary', legacy);
  const preserved = { preserved: true };
  await rawRecord(`legacy-backup:${legacy.revision}`, preserved);
  await expect(writeVault(accounts, legacy.revision)).rejects.toThrow('保存失败');
  expect(await rawRecord('primary')).toEqual(legacy);
  expect(await rawRecord(`legacy-backup:${legacy.revision}`)).toEqual(preserved);
});

test('validates account schema, duplicates, count and byte limits before any write or recovery', async () => {
  const record = await writeVault(accounts, null);
  const invalid = [[account, account], [{ ...account, period: 0 }],
    Array.from({ length: 1001 }, () => ({ ...account, id: crypto.randomUUID() })),
    Array.from({ length: 1000 }, () => ({ ...account, id: crypto.randomUUID(), secret: 'A'.repeat(1024) }))];
  for (const value of invalid) {
    await expect(writeVault(value, record.revision)).rejects.toThrow();
    await expect(recoverVault(value)).rejects.toThrow();
    expect(await readVault()).toEqual(record);
  }
});

test('captures validated accounts before awaiting the database', async () => {
  const input = [{ ...account }];
  const pending = writeVault(input, null);
  input[0]!.label = 'Changed after call';
  input.push({ ...account });
  const record = await pending;
  expect(record.accounts).toEqual(accounts);
  expect(await readVault()).toEqual(record);
});

test('persists domain rules through independent IDB reads, backup restore and CAS updates', async () => {
  const scoped = { ...account, domains: ['EXAMPLE.com.', '*.BÜCHER.example'] };
  const record = await writeVault([scoped], null);
  expect(record.accounts[0]!.domains).toEqual(['example.com', '*.xn--bcher-kva.example']);
  scoped.domains[0] = 'changed.example';
  const reloaded = await readVault();
  expect(reloaded).toEqual(record);
  if (!reloaded || !('accounts' in reloaded)) throw new Error('Expected a plaintext vault');
  const restored = parseBackup(serializeBackup(reloaded.accounts));
  const next = await writeVault([...restored, { ...account, id: crypto.randomUUID() }], record.revision);
  expect(await readVault()).toEqual(next);
  expect(next.accounts[0]!.domains).toEqual(['example.com', '*.xn--bcher-kva.example']);
  expect(Object.hasOwn(next.accounts[1]!, 'domains')).toBe(false);
});

test('rejects invalid stored domains without overwriting records and preserves rules on recovery', async () => {
  const current = await writeVault(accounts, null);
  for (const domains of [['https://example.com'], ['*.127.0.0.1'], [''], new Array(1)]) {
    const invalid = [{ ...account, domains }];
    await expect(writeVault(invalid, current.revision)).rejects.toThrow();
    await expect(recoverVault(invalid)).rejects.toThrow();
    expect(await readVault()).toEqual(current);
  }
  const corrupt = { ...current, accounts: [{ ...account, domains: ['example.com:443'] }] };
  await rawRecord('primary', corrupt);
  await expect(readVault()).rejects.toThrow('保险库记录损坏');
  await expect(writeVault(accounts, current.revision)).rejects.toThrow('保险库记录损坏');
  expect(await rawRecord('primary')).toEqual(corrupt);
  const recovered = await recoverVault([{ ...account, domains: ['example.com', '*.example.com'] }]);
  expect(await readVault()).toEqual(recovered);
  expect(recovered.accounts[0]!.domains).toEqual(['example.com', '*.example.com']);
});
