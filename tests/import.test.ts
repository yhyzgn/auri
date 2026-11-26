import { expect, test } from 'bun:test';
import { mergeImportedAccounts, parseOtpText } from '../lib/import';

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
