import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

const phrase = 'synthetic backup passphrase';
const username = 'fixture-user';
const credential = 'fixture-app-password';
const secret = 'A'.repeat(32);
const davUrl = 'https://dav.example.test/secure/auri-backup.json';
const backupButton = (page: Page) => page.getByRole('button', { name: '加密备份', exact: true });
const restoreButton = (page: Page) => page.getByRole('button', { name: '从远端恢复', exact: true });
const locationField = (page: Page) => page.getByLabel('WebDAV 文件地址', { exact: true });
const phraseField = (page: Page) => page.getByLabel('备份口令', { exact: true });
const confirmField = (page: Page) => page.getByLabel('确认备份口令（仅备份时填写）', { exact: true });

async function add(page: Page, label: string) {
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByRole('button', { name: '添加密钥', exact: true }).click();
  await page.getByLabel('密钥名称', { exact: true }).fill('Synthetic');
  await page.getByLabel('备注（可选）', { exact: true }).fill(label);
  await page.getByLabel('设置密钥（Base32）', { exact: true }).fill(secret);
  await page.getByRole('button', { name: '保存密钥', exact: true }).click();
  await expect(page.getByText('密钥已保存。', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '返回密钥', exact: true }).click();
}

async function fillDav(page: Page, passphrase = phrase) {
  await page.getByLabel('WebDAV 用户名', { exact: true }).fill(username);
  await page.getByLabel('WebDAV 应用密码', { exact: true }).fill(credential);
  await phraseField(page).fill(passphrase);
}

// The extension, forms, WebCrypto, network client, storage and restore dialog run in Chromium.
// Replace only interactive browser grants and Google sign-in in this temporary profile.
async function simulateGrants(page: Page, grant = true) {
  await page.evaluate(allowed => {
    const requests: unknown[] = [];
    Reflect.set(globalThis, '__auriPermissions', requests);
    const chrome = Reflect.get(globalThis, 'chrome');
    const browser = Reflect.get(globalThis, 'browser');
    const api = browser?.runtime?.id ? browser : chrome;
    api.permissions.request = async (value: unknown) => { requests.push(value); return allowed; };
    const redirect = `https://${api.runtime.id}.chromiumapp.org/`;
    const identity = {
      getRedirectURL: () => redirect,
      launchWebAuthFlow: async ({ url }: { url: string }) => {
        const query = new URL(url).searchParams;
        if (query.get('redirect_uri') !== redirect || query.get('scope') !== 'https://www.googleapis.com/auth/drive.appdata') return;
        return `${redirect}#access_token=fixture-drive&token_type=Bearer&state=${query.get('state')}`;
      },
    };
    if (api.identity) Object.assign(api.identity, identity);
    else Object.defineProperty(api, 'identity', { value: identity, configurable: true });
  }, grant);
}

const grants = (page: Page) => page.evaluate(() => Reflect.get(globalThis, '__auriPermissions'));

async function routeFiles(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }] });
  let stored = '';
  const calls: { url: string; method: string; body: string; headers: Headers }[] = [];
  cdp.on('Fetch.requestPaused', async ({ requestId, request }) => {
    const headers = new Headers(request.headers);
    const body = request.postData ?? '';
    const url = new URL(request.url);
    const method = request.method;
    const fulfill = (responseCode: number, value = '') => cdp.send('Fetch.fulfillRequest', { requestId, responseCode,
      responseHeaders: [
        { name: 'Access-Control-Allow-Origin', value: '*' },
        { name: 'Access-Control-Allow-Methods', value: 'GET, PUT, POST, PATCH, OPTIONS' },
        { name: 'Access-Control-Allow-Headers', value: 'Authorization, PRIVATE-TOKEN, Content-Type, If-None-Match, If-Match, Cache-Control, Pragma' },
        { name: 'Access-Control-Expose-Headers', value: 'ETag' },
        { name: 'ETag', value: '"fixture-revision"' }, { name: 'Content-Type', value: 'application/json' },
      ], body: Buffer.from(value).toString('base64') });
    if (method === 'OPTIONS') return fulfill(200);
    calls.push({ url: url.href, method, body, headers });
    if (url.href === davUrl) {
      if (method === 'GET') return stored ? fulfill(200, stored) : fulfill(404);
      if (method === 'PUT') { stored = body; return fulfill(201); }
    }
    if (url.hostname === 'www.googleapis.com') {
      if (url.pathname === '/drive/v3/files') return fulfill(200, JSON.stringify({ files: stored ? [{ id: 'fixture-id', version: '1' }] : [] }));
      if (url.pathname === '/upload/drive/v3/files' && method === 'POST') {
        stored = body.split('\r\n\r\n')[2]?.split('\r\n')[0] ?? '';
        return fulfill(200, JSON.stringify({ id: 'fixture-id' }));
      }
      if (url.pathname === '/drive/v3/files/fixture-id' && url.searchParams.get('alt') === 'media') return fulfill(200, stored);
    }
    if (url.hostname === 'api.github.com' && url.pathname === '/repos/owner/project/contents/auri-backup.json') {
      const sha = 'f'.repeat(40);
      if (method === 'GET') return stored ? fulfill(200, JSON.stringify({ type: 'file', sha, size: stored.length,
        path: 'auri-backup.json', encoding: 'base64', content: Buffer.from(stored).toString('base64') })) : fulfill(404);
      if (method === 'PUT') {
        stored = Buffer.from(JSON.parse(body).content, 'base64').toString();
        return fulfill(201, JSON.stringify({ commit: { sha } }));
      }
    }
    return fulfill(403, 'synthetic service error');
  });
  return { calls, stored: () => stored };
}

test('migrates a remembered WebDAV destination without retaining its plaintext or credentials', async ({ extensionContext, extensionUrl }) => {
  const page = await extensionContext.newPage();
  await page.goto(extensionUrl);
  await page.evaluate(url => localStorage.setItem('auri-remote-location', JSON.stringify({ provider: 'webdav', url })), davUrl);
  await page.reload();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('auri-remote-location'))).toBeNull();
  await page.goto(`${extensionUrl}?remote=1`);
  await expect(locationField(page)).toHaveValue(davUrl);
  await expect(page.getByLabel('WebDAV 应用密码')).toHaveValue('');
  const encrypted = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('auri');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const request = db.transaction('vault').objectStore('vault').get('auri-remote-location');
    db.close();
    return new Promise<boolean>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result.key.extractable === false && request.result.data instanceof ArrayBuffer && !('url' in request.result));
      request.onerror = () => reject(request.error);
    });
  });
  expect(encrypted).toBe(true);
});

test('WebDAV manual encrypted backup remembers only the location, rejects wrong keys and restores after confirmation', async ({ extensionContext, extensionUrl }) => {
  const editor = await extensionContext.newPage();
  await editor.goto(extensionUrl);
  await add(editor, 'first');
  await editor.getByRole('button', { name: '设置', exact: true }).click();
  await editor.getByRole('button', { name: '导入与备份', exact: true }).click();
  const opened = extensionContext.waitForEvent('page');
  await editor.getByRole('link', { name: '远程备份', exact: true }).click();
  const page = await opened;
  await expect(page).toHaveURL(`${extensionUrl}?remote=1`);
  await expect(page.getByRole('heading', { name: '远程备份', exact: true })).toBeVisible();
  const service = await routeFiles(page);
  await simulateGrants(page);
  await page.getByRole('radio', { name: 'WebDAV' }).check();
  await locationField(page).fill(davUrl);
  await fillDav(page);
  await confirmField(page).fill('incorrect synthetic phrase');
  await page.getByRole('checkbox', { name: '记住备份位置' }).check();
  await backupButton(page).click();
  await expect(page.getByRole('alert')).toContainText('不一致');
  expect(await grants(page)).toEqual([]);
  expect(service.calls).toEqual([]);
  await confirmField(page).fill(phrase);
  await backupButton(page).click();
  await expect(page.getByText('已加密备份 1 个密钥。', { exact: true })).toBeVisible();
  expect(await grants(page)).toEqual([{ origins: ['https://dav.example.test/*'] }]);
  expect(service.calls.map(call => call.method)).toEqual(['GET', 'PUT']);
  expect(service.calls[1]!.headers.get('if-none-match')).toBe('*');
  expect(JSON.parse(service.stored()).format).toBe('auri-remote');
  const local = await page.evaluate(() => JSON.stringify(localStorage));
  expect(local).not.toContain(davUrl);
  for (const value of [secret, username, credential, phrase, 'Synthetic']) {
    expect(local).not.toContain(value);
    expect(service.stored()).not.toContain(value);
  }
  await editor.goto(extensionUrl);
  await add(editor, 'second');
  await fillDav(page);
  await confirmField(page).fill(phrase);
  await backupButton(page).click();
  await expect(page.getByRole('alert')).toContainText('重新打开远程备份页');
  expect(service.calls.map(call => call.method)).toEqual(['GET', 'PUT', 'GET']);
  await page.reload();
  await expect(locationField(page)).toHaveValue(davUrl);
  await expect(phraseField(page)).toHaveValue('');
  await expect(page.getByLabel('WebDAV 应用密码')).toHaveValue('');
  expect(service.calls).toHaveLength(3);
  await simulateGrants(page);
  const wrong = 'another synthetic phrase';
  await fillDav(page, wrong);
  await confirmField(page).fill(wrong);
  await backupButton(page).click();
  await expect(page.getByRole('alert')).toContainText('口令不正确');
  expect(service.calls.map(call => call.method)).toEqual(['GET', 'PUT', 'GET', 'GET']);
  await phraseField(page).fill(phrase);
  await confirmField(page).clear();
  await restoreButton(page).click();
  await expect(page.getByRole('dialog')).toContainText('替换全部 2 个本地密钥');
  await page.getByRole('dialog').getByRole('button', { name: '取消', exact: true }).click();
  await expect(page.getByText('已取消恢复，本地密钥未更改。')).toBeVisible();
  await page.getByRole('button', { name: '清除已记住的位置' }).click();
  await expect(locationField(page)).toHaveValue('');
  await page.reload();
  await expect(page.getByLabel('Google OAuth 客户端 ID')).toBeEnabled();
  await simulateGrants(page);
  await page.getByRole('radio', { name: 'WebDAV' }).check();
  await expect(locationField(page)).toHaveValue('');
  await locationField(page).fill(davUrl);
  await fillDav(page);
  await restoreButton(page).click();
  await page.getByRole('dialog').getByRole('button', { name: '确认', exact: true }).click();
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await expect(page.getByRole('button', { name: '填充 Synthetic · first 的验证码', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await expect(page.locator('input[type="password"]')).toHaveCount(0);
});

for (const provider of ['Google Drive', 'Git 仓库']) {
  test(`${provider} uploads and restores without persisting credentials or public configuration by default`, async ({ extensionContext, extensionUrl }) => {
    const page = await extensionContext.newPage();
    await page.goto(extensionUrl);
    await add(page, 'initial');
    await page.goto(`${extensionUrl}?remote=1`);
    await expect(backupButton(page)).toBeEnabled();
    const service = await routeFiles(page);
    await simulateGrants(page);
    await page.getByRole('radio', { name: provider }).check();
    const drive = provider === 'Google Drive';
    if (drive) {
      await page.getByText('如何配置 Google Drive？').click();
      await expect(page.getByText(`https://${new URL(extensionUrl).hostname}.chromiumapp.org/`, { exact: true })).toBeVisible();
      await page.getByLabel('Google OAuth 客户端 ID').fill('123456-fixture.apps.googleusercontent.com');
    } else {
      await page.getByLabel('仓库地址').fill('https://github.com/owner/project');
      await page.getByLabel('仓库访问令牌').fill(credential);
    }
    await phraseField(page).fill(phrase);
    await confirmField(page).fill(phrase);
    await backupButton(page).click();
    await expect(page.getByText('已加密备份 1 个密钥。', { exact: true })).toBeVisible();
    expect(await grants(page)).toEqual([drive ? { permissions: ['identity'], origins: ['https://www.googleapis.com/*'] } : { origins: ['https://api.github.com/*'] }]);
    expect(service.calls[0]!.headers.get('authorization')).toBe(`Bearer ${drive ? 'fixture-drive' : credential}`);
    expect(service.stored()).not.toContain(secret);
    expect(await page.evaluate(() => localStorage.getItem('auri-remote-location'))).toBeNull();
    if (!drive) await page.getByLabel('仓库访问令牌').fill(credential);
    await phraseField(page).fill(phrase);
    await restoreButton(page).click();
    await page.getByRole('dialog').getByRole('button', { name: '确认', exact: true }).click();
    await expect(page.getByText('备份已恢复并保存。', { exact: true })).toBeVisible();
    await expect(page.getByRole('listitem')).toHaveCount(1);
  });
}

test('changing providers or hosts discards credentials and denied access never reaches the network', async ({ extensionContext, extensionUrl }, testInfo) => {
  const page = await extensionContext.newPage();
  await page.setViewportSize({ width: 320, height: 660 });
  await page.goto(`${extensionUrl}?remote=1`);
  await expect(backupButton(page)).toBeDisabled();
  const service = await routeFiles(page);
  await simulateGrants(page, false);
  await page.getByRole('radio', { name: 'WebDAV' }).check();
  await locationField(page).fill(davUrl);
  await fillDav(page);
  await locationField(page).fill('https://elsewhere.test/auri.json');
  await expect(page.getByLabel('WebDAV 应用密码')).toHaveValue('');
  await expect(phraseField(page)).toHaveValue('');
  await fillDav(page);
  await page.getByRole('radio', { name: 'Git 仓库' }).check();
  await page.getByLabel('托管平台').selectOption('gitlab');
  await expect(page.getByLabel('仓库访问令牌')).toHaveValue('');
  await expect(phraseField(page)).toHaveValue('');
  await page.getByLabel('仓库地址').fill('https://lab.test/group/project');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('auri-remote-git.png'), fullPage: true });
  await page.getByLabel('仓库访问令牌').fill(credential);
  await phraseField(page).fill(phrase);
  await restoreButton(page).click();
  await expect(page.getByRole('alert')).toContainText('未获浏览器授权');
  expect(service.calls).toEqual([]);
  expect(await grants(page)).toEqual([{ origins: ['https://lab.test/*'] }]);
});
