import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';

const CONSENT_CHECKBOX = '我已了解本地加密的保护范围、明文导出和浏览器同步的风险，同意继续使用 Auri。';
const CONSENT_BUTTON = '我已了解并继续';

async function accept(page: Page) {
  await page.getByRole('checkbox', { name: CONSENT_CHECKBOX, exact: true }).check();
  await page.getByRole('button', { name: CONSENT_BUTTON, exact: true }).click();
}

async function instrumentBrowserApis(page: Page) {
  await page.addInitScript(() => {
    const events: string[] = [];
    Object.defineProperty(window, '__auriE2eEvents', { configurable: true, value: events });
    try {
      const factory = indexedDB;
      const open = factory.open.bind(factory);
      Object.defineProperty(factory, 'open', {
        configurable: true,
        value: (...args: Parameters<IDBFactory['open']>) => {
          events.push('idb.open');
          return open(...args);
        },
      });
    } catch { /* instrumentation is best effort on restricted browser pages */ }
    for (const [namespace, method] of [
      ['tabs', 'query'],
      ['tabs', 'get'],
      ['tabs', 'captureVisibleTab'],
      ['scripting', 'executeScript'],
      ['permissions', 'request'],
      ['identity', 'launchWebAuthFlow'],
    ] as const) {
      for (const apiName of ['chrome', 'browser']) {
        try {
          const api = Reflect.get(globalThis, apiName);
          const target = api && typeof api === 'object' ? Reflect.get(api, namespace) : null;
          const original = target && typeof target === 'object' ? Reflect.get(target, method) : null;
          if (typeof original !== 'function' || !target || typeof target !== 'object') continue;
          Reflect.set(target, method, (...args: unknown[]) => {
            events.push(`${namespace}.${method}`);
            return Reflect.apply(original, target, args);
          });
        } catch { /* instrumentation is best effort on restricted browser pages */ }
      }
    }
  });
}

function events(page: Page) {
  return page.evaluate(() => {
    const value = Reflect.get(globalThis, '__auriE2eEvents');
    return Array.isArray(value) && value.every(item => typeof item === 'string') ? value : [];
  });
}

test.describe('data-use consent gate', () => {
  test.use({ dataConsent: false });

  test('cannot enter until the explicit checkbox is checked', async ({ extensionContext, extensionUrl }) => {
    const page = await extensionContext.newPage();
    await page.goto(extensionUrl);
    const checkbox = page.getByRole('checkbox', { name: CONSENT_CHECKBOX, exact: true });
    const continueButton = page.getByRole('button', { name: CONSENT_BUTTON, exact: true });
    await expect(checkbox).toBeVisible();
    const notice = page.getByRole('complementary', { name: '重要安全提示' });
    await expect(notice).toContainText('导出的 JSON、TXT 含明文密钥');
    await expect(notice).toContainText(/无需主密码.*能使用此配置文件的人也能打开 Auri/);
    await expect(continueButton).toBeDisabled();
    await expect(page.getByRole('button', { name: '设置', exact: true })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: '设置', exact: true })).toHaveCount(0);
    await checkbox.check();
    await expect(continueButton).toBeEnabled();
    await expect(page.getByRole('button', { name: '设置', exact: true })).toHaveCount(0);
  });

  test('does not read vault or inspect tabs before consent', async ({ extensionContext, extensionUrl }) => {
    const page = await extensionContext.newPage();
    await instrumentBrowserApis(page);
    await page.goto(extensionUrl);
    await expect(page.getByRole('checkbox', { name: CONSENT_CHECKBOX, exact: true })).toBeVisible();
    expect(await events(page)).toEqual([]);
    await accept(page);
    await expect.poll(() => events(page)).toContain('idb.open');
    await expect.poll(() => events(page)).toContain('tabs.query');
  });

  test('keeps the import deep-link destination behind the gate', async ({ extensionContext, extensionUrl }) => {
    const page = await extensionContext.newPage();
    await page.goto(`${extensionUrl}?import=1`);
    await expect(page.getByRole('checkbox', { name: CONSENT_CHECKBOX, exact: true })).toBeVisible();
    await accept(page);
    await expect(page).toHaveURL(`${extensionUrl}?import=1`);
    await expect(page.getByRole('heading', { name: '导入密钥', exact: true })).toBeVisible();
    await expect(page.getByLabel('密钥文件', { exact: true })).toBeVisible();
  });

  test('keeps the restore deep-link destination behind the gate', async ({ extensionContext, extensionUrl }) => {
    const page = await extensionContext.newPage();
    await page.goto(`${extensionUrl}?restore=1`);
    await expect(page.getByRole('checkbox', { name: CONSENT_CHECKBOX, exact: true })).toBeVisible();
    await accept(page);
    await expect(page).toHaveURL(`${extensionUrl}?restore=1`);
    await expect(page.getByRole('heading', { name: '恢复备份', exact: true })).toBeVisible();
    await expect(page.getByLabel('Auri 备份文件', { exact: true })).toBeVisible();
  });

  test('gates remote backup and renews the previous local-only consent before loading data', async ({ extensionContext, extensionUrl }) => {
    const page = await extensionContext.newPage();
    await page.goto(extensionUrl);
    await page.evaluate(() => localStorage.setItem('auri-data-use-consent', '2026-11-27-issuer-icons'));
    await instrumentBrowserApis(page);
    const network: string[] = [];
    page.on('request', request => { if (request.url().startsWith('https://')) network.push(request.url()); });
    await page.goto(`${extensionUrl}?remote=1`);
    await expect(page.getByRole('checkbox', { name: CONSENT_CHECKBOX, exact: true })).toBeVisible();
    await expect(page.getByText('可选远程备份', { exact: true })).toBeVisible();
    await expect(page.getByText(/不保存服务凭据或备份口令/)).toBeVisible();
    await expect(page.getByText(/Google 或 Microsoft 的浏览器同步服务会接收可读取的密钥/)).toBeVisible();
    await expect(page.getByText('浏览器同步：同步副本不经 Auri 额外加密', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: '远程备份', exact: true })).toHaveCount(0);
    expect(await events(page)).toEqual([]);
    expect(network).toEqual([]);
    await accept(page);
    await expect(page).toHaveURL(`${extensionUrl}?remote=1`);
    await expect(page.getByRole('heading', { name: '远程备份', exact: true })).toBeVisible();
    await expect.poll(() => events(page)).toContain('idb.open');
    expect(await events(page)).not.toContain('permissions.request');
    expect(await events(page)).not.toContain('identity.launchWebAuthFlow');
    expect(network).toEqual([]);
  });

  test('migrates a v2 vault only after renewed consent and reopens it without a password', async ({ extensionContext, extensionUrl }) => {
    const page = await extensionContext.newPage();
    await page.goto(extensionUrl);
    await page.evaluate(async () => {
      localStorage.setItem('auri-data-use-consent', '2026-12-14-remote-backup');
      const opened = Promise.withResolvers<IDBDatabase>();
      const request = indexedDB.open('auri', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('vault');
      request.onsuccess = () => opened.resolve(request.result);
      request.onerror = () => opened.reject(request.error);
      const database = await opened.promise;
      const transaction = database.transaction('vault', 'readwrite');
      const completed = Promise.withResolvers<void>();
      transaction.oncomplete = () => completed.resolve();
      transaction.onabort = () => completed.reject(transaction.error);
      transaction.objectStore('vault').put({
        format: 'auri-local', version: 2, revision: crypto.randomUUID(),
        accounts: [{
          id: crypto.randomUUID(), issuer: 'Synthetic', label: 'Migration', secret: 'JBSWY3DPEHPK3PXP',
          algorithm: 'SHA-256', digits: 8, period: 45,
        }],
      }, 'primary');
      database.close();
      await completed.promise;
    });
    await instrumentBrowserApis(page);
    await page.reload();
    await expect(page.getByRole('checkbox', { name: CONSENT_CHECKBOX, exact: true })).toBeVisible();
    expect(await events(page)).toEqual([]);
    await accept(page);
    const account = { name: '填充 Synthetic · Migration 的验证码', exact: true };
    await expect(page.getByRole('button', account)).toBeVisible();
    const storage = await page.evaluate(async () => {
      const opened = Promise.withResolvers<IDBDatabase>();
      const request = indexedDB.open('auri', 1);
      request.onsuccess = () => opened.resolve(request.result);
      request.onerror = () => opened.reject(request.error);
      const database = await opened.promise;
      const transaction = database.transaction('vault');
      const store = transaction.objectStore('vault');
      const record = store.get('primary');
      const records = store.getAll();
      const completed = Promise.withResolvers<void>();
      transaction.oncomplete = () => completed.resolve();
      transaction.onabort = () => completed.reject(transaction.error);
      database.close();
      await completed.promise;
      const primary = record.result;
      const { key, iv, data } = primary.sealed;
      const serialized = JSON.stringify(records.result);
      return {
        format: primary.format, version: primary.version, algorithm: key.algorithm,
        protectedKey: key instanceof CryptoKey && !key.extractable,
        validIv: iv instanceof Uint8Array && iv.byteLength === 12,
        ciphertext: data instanceof ArrayBuffer && data.byteLength > 16,
        plaintext: /accounts|Synthetic|Migration/.test(serialized) || serialized.includes('JBSWY3DPEHPK3PXP'),
      };
    });
    expect(storage).toEqual({
      format: 'auri-local', version: 3, algorithm: { name: 'AES-GCM', length: 256 },
      protectedKey: true, validIv: true, ciphertext: true, plaintext: false,
    });
    await page.close();
    const reopened = await extensionContext.newPage();
    await reopened.goto(extensionUrl);
    await expect(reopened.getByRole('button', account)).toHaveAccessibleDescription(/^验证码 \d{8}$/);
    await expect(reopened.locator('input[type=password]')).toHaveCount(0);
  });

  test('persists an accepted decision across extension page reopen', async ({ extensionContext, extensionUrl }) => {
    const first = await extensionContext.newPage();
    await first.goto(extensionUrl);
    await accept(first);
    await first.close();
    const reopened = await extensionContext.newPage();
    await reopened.goto(extensionUrl);
    await expect(reopened.getByRole('button', { name: '设置', exact: true })).toBeVisible();
    await expect(reopened.getByRole('checkbox', { name: CONSENT_CHECKBOX, exact: true })).toHaveCount(0);
  });

  test('stays gated when consent storage cannot be written', async ({ extensionContext, extensionUrl }) => {
    const page = await extensionContext.newPage();
    await page.addInitScript(() => {
      const nativeSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === 'auri-data-use-consent') throw new DOMException('blocked', 'QuotaExceededError');
        return nativeSetItem.call(this, key, value);
      };
    });
    await page.goto(extensionUrl);
    await accept(page);
    await expect(page.getByRole('checkbox', { name: CONSENT_CHECKBOX, exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '设置', exact: true })).toHaveCount(0);
    await expect(page.getByRole('alert')).toContainText('无法保存确认状态');
  });

  test('does not start scan APIs when a direct scan deep link is gated', async ({ extensionContext, extensionUrl }) => {
    const page = await extensionContext.newPage();
    await instrumentBrowserApis(page);
    await page.goto(extensionUrl.replace('/popup.html', '/scan.html?tab=1'));
    await expect(page.getByRole('checkbox', { name: CONSENT_CHECKBOX, exact: true })).toBeVisible();
    expect(await events(page)).toEqual([]);
    await expect(page.getByRole('heading', { name: '从网页框选二维码', exact: true })).toHaveCount(0);
  });

  test('requires renewed consent before mapped issuer favicon requests and preserves existing data', async ({ extensionContext, extensionUrl }) => {
    const page = await extensionContext.newPage();
    await page.goto(extensionUrl);
    const requests: string[] = [];
    const cdp = await extensionContext.newCDPSession(page);
    await cdp.send('Fetch.enable', { patterns: [{ urlPattern: 'https://github.com/*', resourceType: 'Image' }] });
    cdp.on('Fetch.requestPaused', async ({ requestId, request }) => {
      requests.push(request.url);
      await cdp.send('Fetch.failRequest', { requestId, errorReason: 'Failed' });
    });
    await accept(page);
    await page.getByRole('button', { name: '设置', exact: true }).click();
    await page.getByRole('button', { name: '添加密钥', exact: true }).click();
    await page.getByLabel('密钥名称', { exact: true }).fill('GitHub');
    await page.getByLabel('设置密钥（Base32）', { exact: true }).fill('JBSWY3DPEHPK3PXP');
    await page.getByRole('button', { name: '保存密钥', exact: true }).click();
    await expect(page.getByText('密钥已保存。', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '返回密钥', exact: true }).click();
    await expect.poll(() => requests.length).toBe(1);
    requests.length = 0;
    await page.evaluate(() => localStorage.setItem('auri-data-use-consent', '2026-11-27'));
    await page.reload();
    await expect(page.getByRole('checkbox', { name: CONSENT_CHECKBOX, exact: true })).toBeVisible();
    await expect(page.getByText('GitHub', { exact: true })).toHaveCount(0);
    await expect(page.getByText('显示密钥卡片时', { exact: false })).toContainText('未配置域名');
    expect(requests).toEqual([]);
    await accept(page);
    await expect(page.getByRole('button', { name: '填充 GitHub 的验证码', exact: true })).toBeVisible();
    await expect.poll(() => requests.length).toBe(1);
  });

  test('keeps the gate keyboard-focusable and overflow-free at store widths and themes', async ({ extensionContext, extensionUrl }, testInfo) => {
    const page = await extensionContext.newPage();
    await page.goto(extensionUrl);
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await page.reload();
      await expect(page.getByRole('checkbox', { name: CONSENT_CHECKBOX, exact: true })).toBeVisible();
      await page.getByRole('checkbox', { name: CONSENT_CHECKBOX, exact: true }).focus();
      await expect(page.getByRole('checkbox', { name: CONSENT_CHECKBOX, exact: true })).toBeFocused();
      for (const width of [320, 377]) {
        await page.setViewportSize({ width, height: 800 });
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        await page.screenshot({ path: testInfo.outputPath(`consent-${colorScheme}-${width}.png`), fullPage: true });
      }
    }
  });
});
