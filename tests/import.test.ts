import { expect, test } from 'bun:test';
import { mergeImportedAccounts, parseImportFile, parseOtpText, serializeOtpText } from '../lib/import';
import { serializeBackup } from '../lib/vault';

const uri = 'otpauth://totp/Example:alice?secret=JBSWY3DPEHPK3PXP&issuer=Example';

test('imports CRLF, BOM, encoded labels and standard parameters', () => {
  const [first, second] = parseOtpText(`\uFEFF${uri}\r\n\r\notpauth://totp/Other%20Co%3Abob%40example.test?secret=MFRGGZDFMZTWQ2LK&issuer=Other%20Co&algorithm=SHA512&digits=8&period=60\r\n`);
  expect(first).toMatchObject({ issuer: 'Example', label: 'alice', algorithm: 'SHA-1', digits: 6, period: 30 });
  expect(second).toMatchObject({ issuer: 'Other Co', label: 'bob@example.test', algorithm: 'SHA-512', digits: 8, period: 60 });
  expect(parseOtpText('otpauth://totp/alice?secret=JBSWY3DPEHPK3PXP')[0]).toMatchObject({ issuer: 'alice', label: 'alice' });
});

test('rejects the entire input with line-only errors and no secret echoes', () => {
  for (const bad of [
    'not-a-uri', uri.replace('totp', 'hotp'), uri + '&counter=1', uri + '&secret=OTHER',
    uri.replace('issuer=Example', 'issuer=Mismatch'), uri.replace('alice', '%ZZ'),
    uri.replace('alice', '%FF'), uri.replace('JBSWY3DPEHPK3PXP', 'invalid0'),
    uri + '&digits=7', uri + '&period=0', uri + '&period=1e2', uri + '&algorithm=MD5',
    uri.replace('/Example:alice', '//Example:alice'), uri + '#fragment',
    uri.replace('Example:alice', 'extra/../Example:alice'), uri + '#',
    uri.replace('Example:alice', 'Example:'), uri.replace('Example:alice', 'Example:%20'),
    uri.replace('Example:alice', ''),
  ]) {
    let failure: unknown;
    try { parseOtpText(`${uri}\n${bad}`); }
    catch (error) { failure = error; }
    expect(failure).toBeInstanceOf(Error);
    const message = (failure as Error).message;
    expect(message).toContain('第 2 行');
    expect(message).not.toContain('第 1 行');
    expect(message).not.toContain('JBSWY3DPEHPK3PXP');
    expect(message).not.toContain(bad);
  }
  expect(() => parseOtpText(' \n')).toThrow('没有');
  expect(() => parseOtpText('x'.repeat(1024 * 1024 + 1))).toThrow('1 MiB');
  expect(() => parseOtpText(Array(1001).fill(uri).join('\n'))).toThrow('1000');
});

test('deduplicates OTP identity without replacing existing accounts', () => {
  const existing = parseOtpText(uri);
  const imported = parseOtpText(`${uri.replace('Example:alice', 'Example:renamed')}\n${uri}&algorithm=SHA256\n${uri}&algorithm=SHA256`);
  const result = mergeImportedAccounts(existing, imported);
  expect(result.added).toBe(1);
  expect(result.skipped).toBe(2);
  expect(result.accounts[0]).toBe(existing[0]);
  expect(result.accounts[0]!.label).toBe('alice');
  expect(existing).toHaveLength(1);
  expect(result.accounts[1]!.algorithm).toBe('SHA-256');
  expect(() => mergeImportedAccounts(Array(1000).fill(existing[0]), parseOtpText(uri + '&digits=8'))).toThrow('1000');
});

test('detects strict v2 backups without extending QR parsing to JSON', () => {
  const account = { ...parseOtpText(uri)[0]!, label: '', domains: ['*.example.test'] };
  const json = serializeBackup([account]);
  expect(parseImportFile(`\uFEFF \r\n${json}`)).toEqual([account]);
  expect(parseImportFile(serializeBackup([]))).toEqual([]);
  expect(() => parseOtpText(json)).toThrow();
  for (const invalid of [json.slice(0, -1), json.replace('"version":2', '"version":1'),
    JSON.stringify([account]), `${json}\n${uri}`, `${uri}\n${json}`]) {
    expect(() => parseImportFile(invalid)).toThrow();
  }
  expect(() => parseImportFile(`\uFEFF${json.padEnd(1024 * 1024 - 2)}`)).toThrow('1 MiB');
});

test('exports interoperable TOTP lines with encoded names, parameters and no website rules', () => {
  const account = { ...parseOtpText(uri + '&algorithm=SHA512&digits=8&period=60')[0]!,
    issuer: '云 +/?&', label: 'a+b%3A#@test', domains: ['private.example'] };
  const blank = { ...parseOtpText(uri)[0]!, label: '' };
  const text = serializeOtpText([account, blank]);
  expect(text).toContain('otpauth://totp/%E4%BA%91%20%2B%2F%3F%26:a%2Bb%253A%23%40test?');
  expect(text).toContain('&issuer=%E4%BA%91%20%2B%2F%3F%26&algorithm=SHA512&digits=8&period=60');
  const { domains, ...portable } = account;
  expect(text).not.toContain(domains[0]!);
  expect(text).not.toContain(account.id);
  const restored = parseImportFile(`\uFEFF${text.replace('\n', '\r\n')}\r\n`);
  expect(restored).toEqual([
    { ...portable, id: restored[0]!.id },
    { ...blank, id: restored[1]!.id, label: blank.issuer },
  ]);
  expect(Object.hasOwn(restored[0]!, 'domains')).toBe(false);
});

test('fails the entire TXT export on unrepresentable names, invalid accounts or encoded size overflow', () => {
  const account = parseOtpText(uri)[0]!;
  expect(() => serializeOtpText([])).toThrow('没有');
  expect(() => serializeOtpText([{ ...account, period: 301 }])).toThrow();
  for (const fields of [{ issuer: 'A:B' }, { label: 'A:B' }, { label: '\uD800' }]) {
    expect(() => serializeOtpText([account, { ...account, ...fields, id: crypto.randomUUID() }])).toThrow('JSON');
  }
  const large = Array.from({ length: 600 }, () => ({ ...account, id: crypto.randomUUID(), label: '界'.repeat(200) }));
  expect(() => serializeOtpText(large)).toThrow('1 MiB');
});

test('remaps conflicting backup IDs only for distinct OTPs and preserves both records', () => {
  const current = { ...parseOtpText(uri)[0]!, domains: ['old.example'] };
  const changed = { ...current, period: 60, domains: ['new.example'] };
  const imported = parseImportFile(serializeBackup([changed, { ...current, id: crypto.randomUUID(), label: 'edited' }]));
  const result = mergeImportedAccounts([current], imported);
  expect(result.added).toBe(1);
  expect(result.skipped).toBe(1);
  expect(result.accounts[0]).toBe(current);
  expect(result.accounts[1]!.id).not.toBe(current.id);
  expect(imported[0]).toEqual(changed);
  expect(parseImportFile(serializeBackup(result.accounts))).toEqual([current, { ...changed, id: result.accounts[1]!.id }]);
});
