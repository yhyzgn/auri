import { describe, expect, test } from 'bun:test';
import { accountIcon, countdown } from '../lib/account-presentation';

describe('remote account icons', () => {
  test('uses only a single validated exact domain and its HTTPS favicon', () => {
    expect(accountIcon({ issuer: 'Private', domains: ['github.com'] })).toBe('https://github.com/favicon.ico');
    expect(accountIcon({ issuer: 'Google', domains: ['private.test'] })).toBe('https://private.test/favicon.ico');
    expect(accountIcon({ issuer: 'Private', domains: [' Example.COM. ', 'example.com'] })).toBe('https://example.com/favicon.ico');
    expect(accountIcon({ issuer: 'Private', domains: ['BÜCHER.example'] })).toBe('https://xn--bcher-kva.example/favicon.ico');
  });

  test('never derives a URL from issuer text', () => {
    for (const issuer of ['GitHub', 'google.com', 'https://github.com', 'Private', '__proto__']) {
      expect(accountIcon({ issuer })).toBeNull();
      expect(accountIcon({ issuer, domains: [] })).toBeNull();
    }
  });

  test('does not choose a host for wildcard or multiple distinct rules', () => {
    for (const domains of [['*.github.com'], ['github.com', '*.github.com'], ['github.com', 'google.com'], ['google.com', 'github.com']]) {
      expect(accountIcon({ issuer: 'Google', domains })).toBeNull();
    }
  });

  test('rejects malformed rules instead of letting URL parsing repair them', () => {
    for (const domain of ['https://github.com', 'github.com/path', 'user@github.com', 'github.com:443', 'github.com?secret=value', 'github.com#fragment', 'github.com\\evil.test', 'github.com\n', '127.1', '']) {
      expect(accountIcon({ issuer: 'GitHub', domains: [domain] })).toBeNull();
      expect(accountIcon({ issuer: 'GitHub', domains: ['github.com', domain] })).toBeNull();
    }
  });
});

describe('countdown presentation', () => {
  test.each([1, 30, 60, 300])('uses fractional progress and proportional colors for a %is period', period => {
    const duration = period * 1000;
    expect(countdown(duration * 4, period)).toEqual({ remaining: period, offset: 0, tone: 'normal' });
    expect(countdown(duration * 4.5, period)).toEqual({ remaining: Math.ceil(period / 2), offset: 50, tone: 'normal' });
    expect(countdown(duration * 4.75, period)).toEqual({ remaining: Math.ceil(period / 4), offset: 75, tone: 'warning' });
    const ending = countdown(duration * 4.9, period);
    expect(ending.remaining).toBe(Math.ceil(period / 10));
    expect(ending.offset).toBeCloseTo(90);
    expect(ending.tone).toBe('ending');
    expect(countdown(duration * 5 - 1, period).remaining).toBe(1);
    expect(countdown(duration * 5, period)).toEqual({ remaining: period, offset: 0, tone: 'normal' });
  });

  test('changes color at one-third and one-sixth remaining without rounding seconds', () => {
    expect(countdown(19_999, 30).tone).toBe('normal');
    expect(countdown(20_000, 30).tone).toBe('warning');
    expect(countdown(24_999, 30).tone).toBe('warning');
    expect(countdown(25_000, 30).tone).toBe('ending');
    expect(countdown(29_125, 30)).toEqual({ remaining: 1, offset: 29_125 / 30_000 * 100, tone: 'ending' });
  });
});
