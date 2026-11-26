import { describe, expect, test } from 'bun:test';
import { createAccount, generateTotp, normalizeSecret, validateAccount } from '../lib/otp';
import type { AccountInput, Algorithm } from '../lib/types';

const input: AccountInput = {
  issuer: 'Synthetic', label: 'RFC fixture', secret: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',
  algorithm: 'SHA-1', digits: 8, period: 30,
};

// RFC 6238 Appendix B uses these public, synthetic ASCII secrets.
function base32(ascii: string): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let value = 0, bits = 0, result = '';
  for (const byte of new TextEncoder().encode(ascii)) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      result += alphabet[(value >>> bits) & 31];
    }
  }
  if (bits) result += alphabet[(value << (5 - bits)) & 31];
  return result;
}

const vectors = [
  [59, '94287082', '46119246', '90693936'],
  [1111111109, '07081804', '68084774', '25091201'],
  [1111111111, '14050471', '67062674', '99943326'],
  [1234567890, '89005924', '91819424', '93441116'],
  [2000000000, '69279037', '90698825', '38618901'],
  [20000000000, '65353130', '77737706', '47863826'],
] as const;
const algorithms: Algorithm[] = ['SHA-1', 'SHA-256', 'SHA-512'];
const secrets = ['12345678901234567890', '12345678901234567890123456789012',
  '1234567890123456789012345678901234567890123456789012345678901234'];

describe('TOTP', () => {
  for (const [seconds, ...codes] of vectors) {
    algorithms.forEach((algorithm, index) => {
      test(`${algorithm} RFC vector at ${seconds}`, async () => {
        const account = createAccount({ ...input, algorithm, secret: base32(secrets[index]!) });
        expect(await generateTotp(account, seconds * 1000)).toBe(codes[index]!);
      });
    });
  }

  test('supports six digits and period boundaries without dropping zeroes', async () => {
    const account = createAccount({ ...input, digits: 6 });
    expect(await generateTotp(account, 1111111109000)).toBe('081804');
    expect(await generateTotp(account, 59000)).toBe(await generateTotp(account, 59999));
    expect(await generateTotp(account, 59999)).not.toBe(await generateTotp(account, 60000));
    const slower = createAccount({ ...input, period: 60 });
    expect(await generateTotp(slower, 118000)).toBe('94287082');
  });

  test('rejects invalid time values and validates accounts before signing', async () => {
    const account = createAccount(input);
    for (const time of [-1, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      await expect(generateTotp(account, time)).rejects.toThrow();
    }
    await expect(generateTotp({ ...account, algorithm: 'MD5' } as never, 0)).rejects.toThrow();
  });
});

describe('account trust boundaries', () => {
  test('normalizes case, separators and valid RFC padding', () => {
    expect(normalizeSecret(' mz xw6===\n')).toBe('MZXW6');
    expect(normalizeSecret('MY======')).toBe('MY');
    const account = createAccount({ ...input, secret: 'my======' });
    expect(account.secret).toBe('MY');
    expect(account.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(validateAccount(account)).toEqual(account);
    expect(createAccount(input).id).not.toBe(account.id);
  });

  test('rejects malformed Base32 instead of guessing or truncating', () => {
    for (const secret of ['', 'A', 'ABC', 'ABCDEF', 'M1', 'M0', 'MY=', 'MY=======', 'M=Y', 'MZ', 'MZXW7', 'MY-======', 'A'.repeat(1025)]) {
      expect(() => normalizeSecret(secret)).toThrow();
    }
    expect(() => normalizeSecret(null as never)).toThrow();
  });

  test('accepts an empty optional note without changing key identity or TOTP output', async () => {
    const account = createAccount({ ...input, label: '' });
    expect(account).toEqual({ ...input, id: expect.any(String), label: '' });
    expect(validateAccount(account)).toEqual(account);
    expect(await generateTotp(account, 59000)).toBe('94287082');
    expect(createAccount({ ...input, label: 'x'.repeat(200) }).label).toHaveLength(200);
  });

  test('rejects unsupported parameters, invalid IDs, fields and unknown properties', () => {
    const account = createAccount(input);
    for (const patch of [
      { algorithm: 'SHA1' }, { digits: 7 }, { period: 0 }, { period: 301 }, { period: 1.5 },
      { issuer: 'x'.repeat(201) }, { label: 42 }, { label: null }, { label: ' ' }, { label: 'x'.repeat(201) },
      { issuer: '' }, { issuer: ' \t\n ' },
      { id: '' }, { id: 'not-a-uuid' }, { secret: 'MZ' }, { extra: true },
    ]) expect(() => validateAccount({ ...account, ...patch })).toThrow();
    expect(() => validateAccount(null)).toThrow();
    expect(() => validateAccount([])).toThrow();
    expect(() => createAccount({ ...input, extra: true } as never)).toThrow();
    expect(() => createAccount({ ...input, id: account.id } as never)).toThrow();
    expect(createAccount({ ...input, period: 1 }).period).toBe(1);
    expect(createAccount({ ...input, period: 300 }).period).toBe(300);
  });
});

test('rejects Unicode lookalikes instead of silently folding them into Base32', () => {
  for (const secret of ['mı', 'mſ', 'ＭＹ', 'MY\u00a0']) {
    expect(() => normalizeSecret(secret)).toThrow();
  }
});
