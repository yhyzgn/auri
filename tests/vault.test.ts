import { expect, test } from 'bun:test';
import { createAccount } from '../lib/otp';
import { parseBackup, serializeBackup, validateAccounts } from '../lib/vault';

const account = createAccount({ issuer: 'Synthetic', label: 'Fixture',
  secret: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', algorithm: 'SHA-1', digits: 6, period: 30 });
const backup = (accounts: unknown) => JSON.stringify({ format: 'auri-backup', version: 2, accounts });

test('roundtrips empty and populated plaintext backups without a password', () => {
  for (const accounts of [[], [account]]) {
    const text = serializeBackup(accounts);
    expect(JSON.parse(text)).toEqual({ format: 'auri-backup', version: 2, accounts });
    expect(parseBackup(text)).toEqual(accounts);
  }
  expect(serializeBackup([account])).toContain(account.secret);
});

test('preserves empty optional notes and existing nonempty notes in the unchanged backup schema', () => {
  const withoutNote = { ...account, id: crypto.randomUUID(), label: '' };
  const original = [account, withoutNote];
  const text = serializeBackup(original);
  expect(JSON.parse(text)).toEqual({ format: 'auri-backup', version: 2, accounts: original });
  expect(parseBackup(text)).toEqual(original);
  expect(parseBackup(backup(original))).toEqual(original);
});

test('rejects malformed, extra, legacy and unsupported backup fields', () => {
  for (const value of [null, [], {}, { format: 'auri-vault', version: 1, accounts: [] },
    { format: 'auri-backup', version: 1, accounts: [] },
    { format: 'auri-backup', version: 2, accounts: [], extra: true }]) {
    expect(() => parseBackup(JSON.stringify(value))).toThrow();
  }
  expect(() => parseBackup('{')).toThrow('JSON');
});

test('validates strict account schemas and duplicate identifiers on input and output', () => {
  for (const accounts of [null, {}, new Array(1), [account, account], [{ ...account, id: 'invalid' }],
    [{ ...account, period: 0 }], [{ ...account, digits: 7 }], [{ ...account, algorithm: 'MD5' }],
    [{ ...account, secret: 'MZ' }], [{ ...account, injected: true }]]) {
    expect(() => validateAccounts(accounts)).toThrow();
    expect(() => parseBackup(backup(accounts))).toThrow();
    expect(() => serializeBackup(accounts as typeof account[])).toThrow();
  }
});

test('accepts 1000 accounts and rejects excess counts', () => {
  const accounts = Array.from({ length: 1000 }, () => ({ ...account, id: crypto.randomUUID() }));
  expect(parseBackup(serializeBackup(accounts))).toEqual(accounts);
  accounts.push({ ...account, id: crypto.randomUUID() });
  expect(() => validateAccounts(accounts)).toThrow('1000');
});

test('bounds both input UTF-8 bytes and serialized account data to 1 MiB', () => {
  expect(() => parseBackup(' '.repeat(1024 * 1024 + 1))).toThrow('1 MiB');
  expect(() => parseBackup('界'.repeat(400000))).toThrow('1 MiB');
  const accounts = Array.from({ length: 1000 }, () => ({ ...account, id: crypto.randomUUID(), secret: 'A'.repeat(1024) }));
  expect(() => validateAccounts(accounts)).toThrow('1 MiB');
  expect(() => serializeBackup(accounts)).toThrow('1 MiB');
  expect(() => parseBackup(backup(accounts))).toThrow('1 MiB');
  const empty = backup([]);
  expect(parseBackup(empty + ' '.repeat(1024 * 1024 - empty.length))).toEqual([]);
});

test('roundtrips optional domains alongside old seven-field accounts in version 2 backups', () => {
  const scoped = createAccount({ issuer: account.issuer, label: account.label, secret: account.secret,
    algorithm: account.algorithm, digits: account.digits, period: account.period,
    domains: ['EXAMPLE.com.', '*.BÜCHER.example'] });
  const restored = parseBackup(serializeBackup([account, scoped]));
  expect(restored).toEqual([account, scoped]);
  expect(Object.hasOwn(restored[0]!, 'domains')).toBe(false);
  expect(restored[1]!.domains).toEqual(['example.com', '*.xn--bcher-kva.example']);
  expect(JSON.parse(serializeBackup(restored)).version).toBe(2);
});

test('rejects invalid optional domain data in backup parsing and serialization', () => {
  for (const domains of [null, 'example.com', ['https://example.com'], ['*.127.0.0.1'], ['']]) {
    const invalid = [{ ...account, domains }];
    expect(() => parseBackup(backup(invalid))).toThrow();
    expect(() => serializeBackup(invalid as never)).toThrow();
  }
});
