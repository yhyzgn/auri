import { readFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const google = 'https://chromewebstore.googleapis.com';
const microsoft = 'https://api.addons.microsoftedge.microsoft.com/v1/products';

async function poll(step, check, pending, success, wait) {
  for (let attempt = 0; attempt < 60; attempt++) {
    if (attempt) await wait(5000);
    const state = await check();
    if (state === success) return;
    if (state !== pending) throw new Error(`${step} failed. Check the store dashboard.`);
  }
  throw new Error(`${step} timed out. Check the dashboard before retrying.`);
}

export async function submit(store, zip, env, send = fetch, wait = sleep) {
  function required(name, pattern = /^\S+$/) {
    const value = env[name];
    if (!value || !pattern.test(value)) throw new Error(`Missing or invalid ${name}`);
    return value;
  }
  const version = required('RELEASE_TAG', /^v\d+\.\d+\.\d+$/).slice(1);
  const headers = {};
  async function request(step, url, body, expected = 200) {
    const response = await send(url, {
      method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(60000),
      headers: body ? { ...headers, 'Content-Type': body === zip ? 'application/zip' : 'application/json' } : headers,
      body,
    });
    if (response.status !== expected) {
      const error = store === 'chrome' && response.status === 400
        ? (await response.json().catch(() => null))?.error : undefined;
      const details = [error?.message, ...(error?.details ?? []).flatMap(detail =>
        [...(detail.errors ?? []), ...(detail.warnings ?? [])].map(problem => problem.description))];
      const reason = details.filter(Boolean).join(' ').replace(/[\r\n]+/g, ' ').slice(0, 1500);
      throw new Error(`${step} returned HTTP ${response.status}. ${reason || 'Check the store dashboard.'}`);
    }
    return response;
  }

  if (store === 'chrome') {
    const publisher = required('CHROME_PUBLISHER_ID', /^[\w-]+$/);
    const item = required('CHROME_EXTENSION_ID', /^[a-p]{32}$/);
    headers.Authorization = `Bearer ${required('CHROME_ACCESS_TOKEN')}`;
    const path = `/v2/publishers/${publisher}/items/${item}`;
    async function status() {
      const result = await (await request('Chrome status', `${google}${path}:fetchStatus`)).json();
      if (result.itemId !== item) throw new Error('Chrome returned a different item.');
      return result;
    }
    const before = await status();
    const hasVersion = revision => revision?.distributionChannels?.some(channel => channel.crxVersion === version);
    if (hasVersion(before.publishedItemRevisionStatus) ||
        (hasVersion(before.submittedItemRevisionStatus) && before.submittedItemRevisionStatus.state === 'PENDING_REVIEW')) {
      return 'Chrome already has this version published or under review.';
    }
    if (['PENDING_REVIEW', 'STAGED'].includes(before.submittedItemRevisionStatus?.state) ||
        before.lastAsyncUploadState === 'IN_PROGRESS' || before.takenDown || before.warned) {
      throw new Error('Check the existing Chrome submission or policy notice before uploading.');
    }
    const upload = await (await request('Chrome upload', `${google}/upload${path}:upload`, zip)).json();
    if (upload.itemId !== item || (upload.crxVersion && upload.crxVersion !== version)) {
      throw new Error('Chrome upload does not match the release.');
    }
    if (upload.uploadState === 'IN_PROGRESS') {
      await poll('Chrome upload', async () => (await status()).lastAsyncUploadState, 'IN_PROGRESS', 'SUCCEEDED', wait);
    } else if (upload.uploadState !== 'SUCCEEDED' || upload.crxVersion !== version) {
      throw new Error('Chrome did not confirm the uploaded version.');
    }
    console.log(`Chrome accepted the ${version} package. Requesting review.`);
    const result = await (await request('Chrome submission', `${google}${path}:publish`,
      JSON.stringify({ publishType: 'DEFAULT_PUBLISH' }))).json();
    if (result.itemId !== item || !['PENDING_REVIEW', 'PUBLISHED', 'PUBLISHED_TO_TESTERS'].includes(result.state)) {
      throw new Error('Chrome did not confirm submission. Check the developer dashboard.');
    }
    const warnings = result.warningInfo?.warnings?.map(warning => warning.description).join(' ');
    return `Chrome ${version} — ${result.state}${warnings ? ` (${warnings})` : ''}`;
  }

  if (store !== 'edge') throw new Error('Expected chrome or edge.');
  const product = required('EDGE_PRODUCT_ID', /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i);
  headers.Authorization = `ApiKey ${required('EDGE_API_KEY')}`;
  headers['X-ClientID'] = required('EDGE_CLIENT_ID');
  const endpoint = `${microsoft}/${product}/submissions`;
  async function operation(step, url, body) {
    const response = await request(step, url, body, 202);
    // Only use the operation ID. Never forward the API key to a returned URL.
    const id = response.headers.get('location')?.split('/').pop();
    if (!id || !/^[\w-]+$/.test(id)) throw new Error(`${step} returned no valid operation ID.`);
    await poll(step, async () => {
      const result = await (await request(step, `${url}/operations/${id}`)).json();
      if (result.id !== id) throw new Error(`${step} returned a different operation.`);
      return result.status;
    }, 'InProgress', 'Succeeded', wait);
  }
  await operation('Edge upload', `${endpoint}/draft/package`, zip);
  await operation('Edge submission', endpoint, JSON.stringify({
    notes: `Auri ${version}. Test offline code generation with a sample TOTP secret. No Auri account is required. Please use test data only.`,
  }));
  return `Edge ${version} submitted for certification. Check Partner Center for the review decision.`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const zip = await readFile(`incoming/${process.env.ASSET}.zip`);
  console.log(await submit(process.argv[2], zip, process.env));
}
