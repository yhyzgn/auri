import { expect, test } from 'bun:test';
import { createAccount } from '../lib/otp';
import { transferBackup, type RemoteAccess, type RemoteTransfer } from '../lib/remote-backup';
import { decryptBackup, encryptBackup, maxRemoteBytes } from '../lib/remote-crypto';
import { driveRedirect } from '../lib/remote-drive';
import type { RemoteFetch } from '../lib/remote-http';
import type { RemoteTarget } from '../lib/remote-target';

const account = createAccount({ issuer: 'Synthetic', label: 'fixture-only', secret: 'A'.repeat(32),
  algorithm: 'SHA-1', digits: 6, period: 30 });
const passphrase = 'test fixture passphrase';
const dav = { provider: 'webdav', url: 'https://vault.test:9443/备份/auri.json' } as const;
const drive = { provider: 'drive', clientId: '123456-synthetic.apps.googleusercontent.com' } as const;
const extensionId = 'a'.repeat(32);
const redirect = driveRedirect(extensionId);
const sha = 'a'.repeat(40);
const credentials = { username: '合成', credential: 'synthetic-abc' };
const scope = 'https://www.googleapis.com/auth/drive.appdata';

function backup(target: RemoteTarget): RemoteTransfer {
  return { action: 'backup', target, passphrase, confirmation: passphrase, accounts: [account], revision: 'r1', ...credentials };
}
function restore(target: RemoteTarget): RemoteTransfer {
  return { action: 'restore', target, passphrase, ...credentials };
}
function run(input: RemoteTransfer, fetchFile: RemoteFetch, access?: Partial<RemoteAccess>, signal = new AbortController().signal) {
  return transferBackup(input, {
    fetch: fetchFile, request: async () => true, extensionId, currentRevision: async () => 'r1',
    getRedirectURL: () => redirect,
    launchWebAuthFlow: async url => {
      const state = new URL(url).searchParams.get('state');
      return `${redirect}#access_token=fixture-drive&token_type=Bearer&state=${state}&scope=${encodeURIComponent(scope)}`;
    },
    ...access,
  }, signal);
}

const missing = () => new Response(null, { status: 404 });

test('permission is requested in the click stack after validation, before encryption, login or network access', async () => {
  let requested = 0;
  let sent = 0;
  const fetchFile: RemoteFetch = async () => { sent++; return missing(); };
  const request: RemoteAccess['request'] = async permissions => {
    requested++;
    expect(permissions).toEqual({ origins: ['https://vault.test/*'] });
    return false;
  };
  const mismatch = { ...backup(dav), confirmation: 'different fixture' };
  await expect(run(mismatch, fetchFile, { request })).rejects.toThrow('不一致');
  expect(requested).toBe(0);
  const pending = run(backup(dav), fetchFile, { request });
  expect(requested).toBe(1);
  await expect(pending).rejects.toThrow('授权');
  expect(sent).toBe(0);
});

test('WebDAV creates conditionally, updates using the read ETag and restores over the exact HTTPS endpoint', async () => {
  let stored = '';
  const methods: string[] = [];
  const fetchFile: RemoteFetch = async (url, init) => {
    expect(url).toBe(new URL(dav.url).href);
    expect(init).toMatchObject({ credentials: 'omit', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer' });
    const headers = new Headers(init.headers);
    expect(headers.get('authorization')).toBe(`Basic ${Buffer.from(`${credentials.username}:${credentials.credential}`).toString('base64')}`);
    methods.push(init.method!);
    if (init.method === 'GET') return stored ? new Response(stored, { headers: { ETag: '"revision-1"' } }) : missing();
    expect(headers.get(stored ? 'If-Match' : 'If-None-Match')).toBe(stored ? '"revision-1"' : '*');
    stored = String(init.body);
    expect(stored).not.toContain(account.secret);
    return new Response(null, { status: 204 });
  };
  await run(backup(dav), fetchFile);
  const previous = stored;
  await run(backup(dav), fetchFile);
  expect(stored).not.toEqual(previous);
  expect(await run(restore(dav), fetchFile)).toEqual([account]);
  expect(methods).toEqual(['GET', 'PUT', 'GET', 'PUT', 'GET']);
});

test('an obsolete local revision stops a stale tab before issuing a remote write', async () => {
  const methods: string[] = [];
  let current = 'r1';
  await expect(run(backup(dav), async (_, init) => {
    methods.push(init.method!);
    current = 'r2';
    return missing();
  }, { currentRevision: async () => current })).rejects.toThrow('重新打开远程备份页');
  expect(methods).toEqual(['GET']);
});

test('WebDAV HTTP 200 pages require a matching readback before claiming success', async () => {
  let stored = '';
  for (const loginPage of [true, false]) {
    const pending = run(backup(dav), async (_, init) => {
      if (init.method === 'GET') return stored ? new Response(stored) : missing();
      stored = loginPage ? '<html>Login</html>' : String(init.body);
      return new Response(null, { status: 200 });
    });
    if (loginPage) await expect(pending).rejects.toThrow('无法确认 WebDAV');
    else {
      await pending;
      expect(await decryptBackup(stored, passphrase)).toEqual([account]);
    }
    stored = '';
  }
});

test('WebDAV refuses unrelated files, incorrect keys, weak ETags and conflicting writes', async () => {
  let writes = 0;
  const encrypted = await encryptBackup([account], passphrase);
  const wrong = await encryptBackup([account], 'a different valid phrase');
  for (const [body, etag, error] of [['other file', '"v"', '口令'], [wrong, '"v"', '口令'], [encrypted, 'W/"v"', 'ETag'],
    [encrypted, '', 'ETag'], [encrypted, '"v"', '变化']] as const) {
    await expect(run(backup(dav), async (_, init) => {
      if (init.method === 'GET') return new Response(body, { headers: { etag } });
      writes++;
      return new Response('secret server response', { status: 412 });
    })).rejects.toThrow(error);
  }
  expect(writes).toBe(1);
});

test('bounds stream length independently of headers and stops on cancellation or access errors', async () => {
  for (const response of [new Response('x', { headers: { 'Content-Length': String(maxRemoteBytes + 1) } }),
    new Response(new ReadableStream({ start(controller) {
      controller.enqueue(new Uint8Array(maxRemoteBytes)); controller.enqueue(new Uint8Array(1)); controller.close();
    } }))]) {
    await expect(run(restore(dav), async () => response)).rejects.toThrow('太大');
  }
  const controller = new AbortController();
  let reads = 0;
  await expect(run(backup(dav), async () => { reads++; controller.abort(); return missing(); }, {}, controller.signal)).rejects.toThrow();
  expect(reads).toBe(1);
  await expect(run(restore(dav), async () => new Response('secret server response', { status: 403 }))).rejects.toThrow('未获得访问权限');
});

test('Drive validates redirect and OAuth state before sending a bearer token, requests only app data with identity', async () => {
  let network = 0;
  const fetchFile: RemoteFetch = async () => { network++; return missing(); };
  const issued: URL[] = [];
  const requests: unknown[] = [];
  for (const response of ['https://elsewhere.test/#access_token=fixture&token_type=Bearer&state=',
    `${redirect}#access_token=fixture&token_type=Bearer&state=wrong`, `${redirect}#error=denied&state=`]) {
    await expect(run(restore(drive), fetchFile, {
      request: async permission => { requests.push(permission); return true; },
      launchWebAuthFlow: async url => {
        const auth = new URL(url);
        issued.push(auth);
        return response + auth.searchParams.get('state');
      },
    })).rejects.toThrow('授权未完成');
  }
  for (const auth of issued) {
    expect(auth.origin).toBe('https://accounts.google.com');
    expect(auth.searchParams.get('scope')).toBe(scope);
    expect(auth.searchParams.get('response_type')).toBe('token');
    expect(auth.searchParams.get('redirect_uri')).toBe(redirect);
    expect(auth.searchParams.get('state')).toBeTruthy();
    expect(auth.searchParams.has('client_secret')).toBe(false);
  }
  expect(new Set(issued.map(url => url.searchParams.get('state'))).size).toBe(3);
  expect(requests[0]).toEqual({ origins: ['https://www.googleapis.com/*'], permissions: ['identity'] });
  await expect(run(restore(drive), fetchFile, { getRedirectURL: () => 'https://elsewhere.test/' })).rejects.toThrow('授权');
  expect(network).toBe(0);
});

test('Drive uses multipart create, validates remote data and version, and updates the original private file', async () => {
  let stored = '';
  let version = '1';
  const uploads: string[] = [];
  const fetchFile: RemoteFetch = async (url, init) => {
    const parsed = new URL(url);
    const headers = new Headers(init.headers);
    expect(parsed.origin).toBe('https://www.googleapis.com');
    expect(headers.get('authorization')).toBe('Bearer fixture-drive');
    if (parsed.pathname === '/drive/v3/files') {
      expect(parsed.searchParams.get('spaces')).toBe('appDataFolder');
      expect(parsed.searchParams.get('q')).toContain('auri-backup.json');
      return Response.json({ files: stored ? [{ id: 'fixture', version: '1' }] : [] });
    }
    if (parsed.pathname === '/drive/v3/files/fixture') {
      return parsed.searchParams.get('alt') === 'media' ? new Response(stored) : Response.json({ version }, { headers: { ETag: '"revision"' } });
    }
    uploads.push(init.method!);
    const body = String(init.body);
    expect(body).not.toContain(account.issuer);
    if (init.method === 'POST') {
      expect(parsed.searchParams.get('uploadType')).toBe('multipart');
      const boundary = headers.get('content-type')!.split('boundary=')[1]!;
      const parts = body.split(`--${boundary}`);
      expect(JSON.parse(parts[1]!.split('\r\n\r\n')[1]!)).toMatchObject({ parents: ['appDataFolder'], name: 'auri-backup.json' });
      stored = parts[2]!.split('\r\n\r\n')[1]!.trim();
    } else {
      expect(parsed.pathname).toBe('/upload/drive/v3/files/fixture');
      expect(headers.get('If-Match')).toBe('"revision"');
      stored = body;
    }
    return Response.json({ id: 'fixture' });
  };
  await run(backup(drive), fetchFile);
  expect(await run(restore(drive), fetchFile)).toEqual([account]);
  await run(backup(drive), fetchFile);
  expect(await decryptBackup(stored, passphrase)).toEqual([account]);
  version = '2';
  await expect(run(backup(drive), fetchFile)).rejects.toThrow('变化');
  expect(uploads).toEqual(['POST', 'PATCH']);
});

for (const provider of ['github', 'gitlab'] as const) {
  test(`${provider} creates and updates encrypted files with encoded paths, immutable revision guards and no account metadata`, async () => {
    const github = provider === 'github';
    const target = { provider, repository: github ? 'https://github.com/owner/repo.git' : 'https://lab.test/org/team/project',
      branch: 'backup/v1', path: 'secure/backup file.json' };
    const expected = github ? 'https://api.github.com/repos/owner/repo/contents/secure/backup%20file.json' :
      'https://lab.test/api/v4/projects/org%2Fteam%2Fproject/repository/files/secure%2Fbackup%20file.json';
    let stored = '';
    const writes: string[] = [];
    const fetchFile: RemoteFetch = async (url, init) => {
      const headers = new Headers(init.headers);
      expect(headers.get(github ? 'authorization' : 'private-token')).toBe(github ? `Bearer ${credentials.credential}` : credentials.credential);
      if (init.method === 'GET') {
        expect(url).toBe(`${expected}?ref=backup%2Fv1`);
        return stored ? Response.json({ type: 'file', sha, last_commit_id: sha, path: target.path, file_path: target.path,
          size: stored.length, encoding: 'base64', content: btoa(stored) }) : missing();
      }
      expect(url).toBe(expected);
      writes.push(init.method!);
      const body = JSON.parse(String(init.body));
      expect(body.branch).toBe(target.branch);
      expect(github ? body.sha : body.last_commit_id).toBe(stored ? sha : undefined);
      expect(String(init.body)).not.toContain(account.issuer);
      stored = atob(body.content);
      expect(stored).not.toContain(account.secret);
      return Response.json(github ? { commit: { sha } } : { file_path: target.path, branch: target.branch });
    };
    await run(backup(target), fetchFile);
    await run(backup(target), fetchFile);
    expect(await run(restore(target), fetchFile)).toEqual([account]);
    expect(writes).toEqual([github ? 'PUT' : 'POST', 'PUT']);
  });
}

test('GitHub Enterprise reads a large immutable raw blob on the same host instead of following download URLs', async () => {
  const accounts = Array.from({ length: 850 }, () => ({ ...account, id: crypto.randomUUID(), secret: 'A'.repeat(800) }));
  const encrypted = await encryptBackup(accounts, passphrase);
  expect(encrypted.length).toBeGreaterThan(1024 * 1024);
  const target = { provider: 'github', repository: 'https://enterprise.test/owner/repo', path: 'file.json', branch: 'main' } as const;
  const urls: string[] = [];
  const restored = await run(restore(target), async url => {
    urls.push(url);
    if (urls.length > 1) return new Response(encrypted);
    return Response.json({ type: 'file', sha, path: target.path, encoding: 'none', size: encrypted.length,
      content: '', download_url: 'https://elsewhere.test/file' });
  });
  expect(restored).toEqual(accounts);
  expect(urls).toEqual(['https://enterprise.test/api/v3/repos/owner/repo/contents/file.json?ref=main',
    `https://enterprise.test/api/v3/repos/owner/repo/git/blobs/${sha}`]);
});
