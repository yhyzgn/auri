import { expect, test } from 'bun:test';
import { submit } from '../.github/scripts/publish-store.mjs';

const zip = new Uint8Array([80, 75, 3, 4]);
const itemId = 'abcdefghijklmnop'.repeat(2);
const env = {
  RELEASE_TAG: 'v1.2.3', CHROME_EXTENSION_ID: itemId, CHROME_PUBLISHER_ID: 'publisher',
  CHROME_ACCESS_TOKEN: 'test-only', EDGE_PRODUCT_ID: '12345678-1234-1234-1234-123456789abc',
  EDGE_CLIENT_ID: 'client', EDGE_API_KEY: 'test-only',
};
const accepted = location => new Response(null, { status: 202, headers: { Location: location } });

function scenario(store, responses, config = env) {
  const calls = [];
  const result = submit(store, zip, config, async (url, options) => {
    calls.push({ url, ...options });
    const reply = responses.shift();
    if (!reply) throw new Error('Unexpected store request');
    return reply instanceof Response ? reply : Response.json(reply);
  }, async () => {});
  return { calls, result };
}

test('Chrome waits for processing and requests standard review with the release ZIP', async () => {
  const { calls, result } = scenario('chrome', [
    { itemId }, { itemId, uploadState: 'IN_PROGRESS' }, { itemId, lastAsyncUploadState: 'IN_PROGRESS' },
    { itemId, lastAsyncUploadState: 'SUCCEEDED' },
    { itemId, state: 'PENDING_REVIEW', warningInfo: { warnings: [{ description: 'Check listing translations.' }] } },
  ]);
  expect(await result).toContain('PENDING_REVIEW (Check listing translations.)');
  const base = `https://chromewebstore.googleapis.com/v2/publishers/publisher/items/${itemId}`;
  expect(calls.map(call => call.url)).toEqual([`${base}:fetchStatus`, `${base.replace('/v2/', '/upload/v2/')}:upload`,
    `${base}:fetchStatus`, `${base}:fetchStatus`, `${base}:publish`]);
  expect(calls[1].body).toBe(zip);
  expect(calls[1].headers.Authorization).toBe('Bearer test-only');
  expect(JSON.parse(calls[4].body)).toEqual({ publishType: 'DEFAULT_PUBLISH' });
});

test('Chrome skips an already published release even on rerun', async () => {
  const { calls, result } = scenario('chrome', [{ itemId, publishedItemRevisionStatus: { distributionChannels: [{ crxVersion: '1.2.3' }] } }]);
  expect(await result).toContain('already');
  expect(calls.map(call => call.method)).toEqual(['GET']);
});

test('Chrome does not submit a failed upload, another version or a different item', async () => {
  for (const upload of [{ itemId, uploadState: 'FAILED' }, { itemId, uploadState: 'SUCCEEDED', crxVersion: '1.2.4' },
    { itemId: 'other', uploadState: 'SUCCEEDED', crxVersion: '1.2.3' }]) {
    const { calls, result } = scenario('chrome', [{ itemId }, upload]);
    await expect(result).rejects.toThrow('Chrome');
    expect(calls.some(call => call.url.endsWith(':publish'))).toBe(false);
  }
});

test('Chrome reports why a valid upload could not enter review', async () => {
  const validation = Response.json({ error: { message: 'Invalid submission', details: [
    { errors: [{ description: 'Enter a description for English.' }] },
  ] } }, { status: 400 });
  const { result } = scenario('chrome', [{ itemId }, { itemId, uploadState: 'SUCCEEDED', crxVersion: '1.2.3' }, validation]);
  await expect(result).rejects.toThrow('Enter a description for English.');
});
test('Chrome treats rejected review as failure even after a synchronous upload', async () => {
  const { result } = scenario('chrome', [{ itemId }, { itemId, uploadState: 'SUCCEEDED', crxVersion: '1.2.3' }, { itemId, state: 'REJECTED' }]);
  await expect(result).rejects.toThrow('did not confirm submission');
});

test('Edge waits for both operations and keeps authentication on the Microsoft origin', async () => {
  const { calls, result } = scenario('edge', [accepted('upload'), { id: 'upload', status: 'InProgress' },
    { id: 'upload', status: 'Succeeded' }, accepted('https://example.invalid/operations/review'),
    { id: 'review', status: 'InProgress' }, { id: 'review', status: 'Succeeded' }]);
  expect(await result).toContain('submitted for certification');
  const endpoint = `https://api.addons.microsoftedge.microsoft.com/v1/products/${env.EDGE_PRODUCT_ID}/submissions`;
  expect(calls.map(call => call.url)).toEqual(['/draft/package', '/draft/package/operations/upload', '/draft/package/operations/upload',
    '', '/operations/review', '/operations/review'].map(path => endpoint + path));
  expect(calls[0].body).toBe(zip);
  expect(calls[0].headers).toEqual({ Authorization: 'ApiKey test-only', 'X-ClientID': 'client', 'Content-Type': 'application/zip' });
  expect(JSON.parse(calls[3].body).notes).toContain('1.2.3');
});

test('Edge fails closed when credentials, upload confirmation or certification are missing', async () => {
  const missing = scenario('edge', [], { ...env, EDGE_API_KEY: '' });
  await expect(missing.result).rejects.toThrow('EDGE_API_KEY');
  expect(missing.calls).toEqual([]);
  for (const replies of [[new Response(null, { status: 401 })], [accepted('')], [accepted('upload'), { id: 'upload', status: 'Failed' }],
    [accepted('upload'), ...Array(60).fill({ id: 'upload', status: 'InProgress' })]]) {
    const { calls, result } = scenario('edge', replies);
    await expect(result).rejects.toThrow('Edge upload');
    expect(calls.some(call => call.url.endsWith('/submissions'))).toBe(false);
  }
  const { result } = scenario('edge', [accepted('upload'), { id: 'upload', status: 'Succeeded' }, accepted('review'), { id: 'review', status: 'Failed' }]);
  await expect(result).rejects.toThrow('Edge submission failed');
});
