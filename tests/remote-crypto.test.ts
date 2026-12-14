import { expect, test } from 'bun:test';
import { createAccount } from '../lib/otp';
import { decryptBackup, encryptBackup } from '../lib/remote-crypto';
import { validateTarget } from '../lib/remote-target';

const account = createAccount({ issuer: 'Synthetic', label: 'fixture-only', secret: 'A'.repeat(32),
  algorithm: 'SHA-256', digits: 8, period: 60, domains: ['example.test'] });
const phrase = 'synthetic remote phrase';

test('fresh authenticated envelopes protect all account fields and reject tampering and incorrect passphrases', async () => {
  const first = await encryptBackup([account], phrase);
  const second = await encryptBackup([account], phrase);
  for (const field of [account.secret, account.label, account.issuer, account.id, 'example.test', phrase]) {
    expect(first).not.toContain(field);
  }
  expect(await decryptBackup(first, phrase)).toEqual([account]);
  const original = JSON.parse(first);
  const other = JSON.parse(second);
  expect(original.salt).not.toEqual(other.salt);
  expect(original.iv).not.toEqual(other.iv);
  await expect(decryptBackup(first, 'wrong synthetic phrase')).rejects.toThrow('口令');
  for (const change of [{ data: other.data }, { iv: other.iv }, { salt: other.salt }, { iterations: 1 },
    { iterations: 999999999 }, { iv: 'AAAA' }, { salt: '' }, { data: 'not base64' },
    { version: 2 }, { format: 'auri-backup' }, { cipher: 'AES-128-GCM' }, { hidden: 'value' }]) {
    await expect(decryptBackup(JSON.stringify({ ...original, ...change }), phrase)).rejects.toThrow('口令');
  }
  await expect(encryptBackup([account], 'too short')).rejects.toThrow('12');
  await expect(encryptBackup([], phrase)).rejects.toThrow('没有');
});

test('authenticated payloads still require a nonempty, valid local backup schema', async () => {
  const header = { format: 'auri-remote', version: 1, kdf: 'PBKDF2-SHA256', iterations: 600000, cipher: 'AES-256-GCM' };
  const encoder = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const material = await crypto.subtle.importKey('raw', encoder.encode(phrase), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: header.iterations },
    material, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  for (const accounts of [[], [account, account], [{ ...account, injected: true }]]) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(JSON.stringify(header)) },
      key, encoder.encode(JSON.stringify({ format: 'auri-backup', version: 2, accounts })));
    const text = JSON.stringify({ ...header, salt: Buffer.from(salt).toString('base64'),
      iv: Buffer.from(iv).toString('base64'), data: Buffer.from(data).toString('base64') });
    await expect(decryptBackup(text, phrase)).rejects.toThrow('有效');
  }
});

test('locations reject credentials, query strings, fragments, wildcards and path normalization tricks', () => {
  for (const url of ['http://dav.test/a', 'https://*.test/file', 'https://dav.test/a?password=no',
    'https://dav.test/a#fragment', 'https://alice:password@dav.test/file', 'https://dav.test/%2e%2e/file',
    'https://dav.test/../file', 'https://dav.test/a%2fb', 'https://dav.test/a%5cb', 'https://dav.test/folder/',
    'https://dav.test/%252E%252E/backup', 'https://dav.test\\@elsewhere.test/file']) {
    expect(() => validateTarget({ provider: 'webdav', url })).toThrow();
  }
  const target = { provider: 'github', repository: 'https://github.com/test/repo', branch: 'backups/main', path: 'data/auri.json' } as const;
  for (const change of [{ branch: 'HEAD' }, { path: '/root' }, { path: 'x/../x' }, { path: '.git/config' },
    { path: 'x%2fy' }, { branch: 'main?key=value' }, { branch: 'refs/../x' }, { repository: 'https://github.com/test/repo/other' }]) {
    expect(() => validateTarget({ ...target, ...change })).toThrow();
  }
  const withSecrets = { ...target, credential: 'pretend-token', username: 'fixture-user', passphrase: phrase };
  expect(validateTarget(withSecrets)).toEqual(target);
});
