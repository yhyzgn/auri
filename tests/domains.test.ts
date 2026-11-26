import { describe, expect, test } from 'bun:test';
import { matchesAccountDomain, matchesDomain, normalizeDomains, parseDomainRules } from '../lib/domains';
import { createAccount, validateAccount } from '../lib/otp';
import { mergeImportedAccounts, parseOtpText } from '../lib/import';

const input = { issuer: 'Synthetic', label: 'Fixture', secret: 'JBSWY3DPEHPK3PXP',
  algorithm: 'SHA-1' as const, digits: 6 as const, period: 30 };

const invalidRules = ['', ' ', '*', '*.', '.example.com', 'example..com', 'example.com..',
  'https://example.com', '//example.com', 'example.com/path', 'example.com\\evil',
  'example.com:443', 'user@example.com', 'example.com?query', 'example.com#fragment',
  'example%2ecom', 'exam ple.com', 'exam\nple.com', '\texample.com', 'example.com\0',
  '**.example.com', 'example.*', '\t*.example.com', '*.example.com\n', 'example\u200b.com',
  'example。com', 'ｅｘａｍｐｌｅ／evil.com',
  '-example.com', 'example-.com', 'under_score.com', 'foo.*.com', '*example.com', '*. example.com',
  '* .example.com',
  'a'.repeat(64) + '.com', 'a'.repeat(63) + '.'.repeat(2) + 'com',
  Array(5).fill('a'.repeat(63)).join('.'), '*.127.0.0.1', '127.1', '127.000.0.1',
  '2130706433', '0x7f000001', '0x7f.0.0.1', '256.0.0.1', '[::1]:443'];

describe('domain rules', () => {
  test('normalizes case, IDNA, trailing dots and duplicates without mutating input', () => {
    const rules = [' Example.COM. ', '*.BÜCHER.Example.', 'example.com', '*.xn--bcher-kva.example'];
    expect(normalizeDomains(rules)).toEqual(['example.com', '*.xn--bcher-kva.example']);
    expect(rules[0]).toBe(' Example.COM. ');
    expect(normalizeDomains([])).toEqual([]);
    expect(normalizeDomains(['localhost', '127.0.0.1'])).toEqual(['localhost', '127.0.0.1']);
  });

  test('accepts a 253-character hostname and rejects a longer one, including after IDNA', () => {
    const boundary = ['a'.repeat(63), 'b'.repeat(63), 'c'.repeat(63), 'd'.repeat(61)].join('.');
    expect(normalizeDomains([boundary, `*.${boundary}`])).toEqual([boundary, `*.${boundary}`]);
    expect(() => normalizeDomains([boundary + 'd'])).toThrow();
    expect(() => normalizeDomains([Array(4).fill('ü'.repeat(57)).join('.')])).toThrow();
  });

  test.each(invalidRules)('rejects malformed or URL-like rule %j', rule => {
    expect(() => normalizeDomains([rule])).toThrow();
  });

  test('rejects nonarrays, nondense arrays, nonstrings and more than 100 entries before deduplication', () => {
    for (const value of [null, undefined, {}, 'example.com', [null], [42], new Array(1),
      ['example.com', , 'other.example'], Array(101).fill('example.com')]) {
      expect(() => normalizeDomains(value)).toThrow();
    }
    const inherited = new Array(1);
    Object.setPrototypeOf(inherited, { 0: 'example.com' });
    expect(() => normalizeDomains(inherited)).toThrow();
    expect(normalizeDomains(Array(100).fill('example.com'))).toEqual(['example.com']);
  });

  test('parses comma/newline textarea rules but does not discard empty entries', () => {
    expect(parseDomainRules(' Example.com, *.BÜCHER.example\r\nlocalhost '))
      .toEqual(['example.com', '*.xn--bcher-kva.example', 'localhost']);
    expect(parseDomainRules(' \n\t ')).toEqual([]);
    for (const text of ['example.com,', ',example.com', 'example.com,,localhost', 'example.com\n\nlocalhost']) {
      expect(() => parseDomainRules(text)).toThrow();
    }
  });

  test('exact domains match only themselves and wildcards match only genuine subdomains', () => {
    expect(matchesDomain('EXAMPLE.com.', ['example.com'])).toBe(true);
    expect(matchesDomain('login.example.com', ['example.com'])).toBe(false);
    expect(matchesDomain('example.com', ['*.example.com'])).toBe(false);
    expect(matchesDomain('login.example.com', ['*.example.com'])).toBe(true);
    expect(matchesDomain('one.two.example.com', ['*.example.com'])).toBe(true);
    expect(matchesDomain('BÜCHER.example.', ['xn--bcher-kva.example'])).toBe(true);
    expect(matchesDomain('localhost', ['localhost'])).toBe(true);
    expect(matchesDomain('127.0.0.1', ['127.0.0.1'])).toBe(true);
    for (const host of ['evil-example.com', 'example.com.evil', 'example.com', 'notexample.com']) {
      expect(matchesDomain(host, ['*.example.com'])).toBe(false);
    }
    for (const host of invalidRules) expect(matchesDomain(host, ['*.example.com'])).toBe(false);
    expect(matchesDomain('example.com', [])).toBe(false);
    expect(matchesDomain('example.com', ['example.com', '*'])).toBe(false);
  });
});

describe('issuer-based site matching', () => {
  test('matches imported Aliyun keys on the root and login subdomains without storing rules', () => {
    const account = parseOtpText('otpauth://totp/Aliyun:fixture?secret=JBSWY3DPEHPK3PXP&issuer=Aliyun')[0]!;
    for (const host of ['aliyun.com', 'www.aliyun.com', 'signin.aliyun.com', 'SIGNIN.ALIYUN.COM.']) {
      expect(matchesAccountDomain(host, account)).toBe(true);
      expect(matchesAccountDomain(host, { ...account, domains: [] })).toBe(true);
    }
    expect(Object.hasOwn(account, 'domains')).toBe(false);
  });

  test('explicit domain rules override issuer inference', () => {
    const account = { issuer: 'Aliyun', domains: ['login.example.com'] };
    expect(matchesAccountDomain('signin.aliyun.com', account)).toBe(false);
    expect(matchesAccountDomain('login.example.com', account)).toBe(true);
    expect(matchesAccountDomain('signin.aliyun.com', { ...account, domains: ['*.aliyun.com'] })).toBe(true);
  });

  test('uses the service label, not a matching subdomain, title or account note', () => {
    for (const host of ['aliyun.com.evil.test', 'aliyun.evil.test', 'notaliyun.com', 'localhost', '127.0.0.1', ...invalidRules]) {
      expect(matchesAccountDomain(host, { issuer: 'Aliyun' })).toBe(false);
    }
    expect(matchesAccountDomain('login.example.co.uk', { issuer: 'Example' })).toBe(true);
    expect(matchesAccountDomain('www.example.com.cn', { issuer: 'Example' })).toBe(true);
    expect(matchesAccountDomain('login.git-hub.com', { issuer: 'GitHub' })).toBe(true);
    expect(matchesAccountDomain('signin.aliyun.com', { issuer: '' })).toBe(false);
    expect(matchesAccountDomain('signin.aliyun.com', { issuer: '阿里云' })).toBe(false);
  });
});

describe('optional account domains', () => {
  test('retains the original seven-field schema without assigning guessed issuer domains', () => {
    const account = createAccount(input);
    expect(Object.hasOwn(account, 'domains')).toBe(false);
    expect(validateAccount(account)).toEqual(account);
    const imported = parseOtpText('otpauth://totp/Example:fixture?secret=JBSWY3DPEHPK3PXP&issuer=Example')[0]!;
    expect(Object.hasOwn(imported, 'domains')).toBe(false);
  });

  test('normalizes the optional eighth field and preserves explicit empty rules', () => {
    const account = createAccount({ ...input, domains: ['EXAMPLE.com.', '*.BÜCHER.example'] });
    expect(account.domains).toEqual(['example.com', '*.xn--bcher-kva.example']);
    expect(validateAccount({ ...account, domains: ['EXAMPLE.com.'] }).domains).toEqual(['example.com']);
    expect(createAccount({ ...input, domains: [] }).domains).toEqual([]);
  });

  test('rejects invalid domains and unknown fields in both account entry points', () => {
    const account = createAccount(input);
    for (const domains of [undefined, null, 'example.com', ['https://example.com'], new Array(1)]) {
      expect(() => createAccount({ ...input, domains } as never)).toThrow();
      expect(() => validateAccount({ ...account, domains })).toThrow();
    }
    for (const extra of [{ extra: true }, { [Symbol('extra')]: true }]) {
      expect(() => createAccount({ ...input, domains: [], ...extra } as never)).toThrow();
      expect(() => validateAccount({ ...account, domains: [], ...extra })).toThrow();
    }
    expect(() => createAccount({ ...input, domains: [], id: account.id } as never)).toThrow();
    expect(() => validateAccount({ ...account, domains: [], secret: 'MZ' })).toThrow();
  });

  test('imports preserve existing domain choices and skip duplicates without overwriting them', () => {
    const existing = createAccount({ ...input, domains: ['example.com', '*.example.com'] });
    const duplicate = createAccount({ ...input, domains: ['other.example'] });
    const fresh = createAccount({ ...input, secret: 'MY', domains: ['new.example'] });
    const result = mergeImportedAccounts([existing], [duplicate, fresh]);
    expect(result).toEqual({ accounts: [existing, fresh], added: 1, skipped: 1 });
    expect(result.accounts[0]!.domains).toEqual(['example.com', '*.example.com']);
    expect(result.accounts[1]!.domains).toEqual(['new.example']);
  });
});

test('rejects array proxies with nonfinite, negative or fractional lengths', () => {
  for (const length of [Infinity, NaN, -1, 1.5]) {
    const value = new Proxy([], { get: (target, key) => key === 'length' ? length : Reflect.get(target, key) });
    expect(() => normalizeDomains(value)).toThrow();
  }
});
