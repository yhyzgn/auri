import { test, expect, withBrowser, loadExtension } from './fixtures';
import type { Page } from '@playwright/test';

// Only the account transport is simulated. Both profiles run the packaged extension,
// including IndexedDB, the browser's sync area, onChanged and the background worker.
const records = (page: Page) => page.evaluate(() => Reflect.get(window, 'chrome').storage.sync.get(null)) as Promise<Record<string, unknown>>;
const deliver = (page: Page, values: Record<string, unknown>) => page.evaluate(
  data => Reflect.get(window, 'chrome').storage.sync.set(data), values);
const entry = (page: Page, issuer: string) => page.getByRole('button', { name: `填充 ${issuer} 的验证码`, exact: true });
const back = (page: Page) => page.getByRole('button', { name: '返回密钥', exact: true }).click();
const toggle = (page: Page) => page.getByRole('checkbox', { name: '浏览器同步', exact: true });

async function preferences(page: Page) {
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByRole('button', { name: '偏好设置' }).click();
  await expect(toggle(page)).toBeEnabled();
}

async function add(page: Page, name: string, char: string) {
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByRole('button', { name: '添加密钥' }).click();
  await page.getByLabel('密钥名称', { exact: true }).fill(name);
  await page.getByLabel('设置密钥（Base32）').fill(char.repeat(16));
  await page.getByLabel('匹配网站（可选）').fill('*.example.test');
  await page.getByRole('button', { name: '保存密钥' }).click();
  await expect(page.getByText('密钥已保存。', { exact: true })).toBeVisible();
  await back(page);
  await expect(entry(page, name)).toBeVisible();
}

async function enable(page: Page) {
  await preferences(page);
  await toggle(page).click();
  await page.getByRole('dialog', { name: '开启浏览器同步？' }).getByRole('button', { name: '开启同步', exact: true }).click();
  await expect(page.locator('#sync-status')).toContainText('已写入浏览器同步区');
}

function delta(values: Record<string, unknown>, before: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(values).filter(([k, v]) => JSON.stringify(before[k]) !== JSON.stringify(v)));
}

async function published(page: Page, before: Record<string, unknown>) {
  await expect.poll(async () => Object.keys(delta(await records(page), before)).some(k => k.startsWith('as:'))).toBe(true);
  return delta(await records(page), before);
}

test('a fresh device imports uploaded keys after the source browser has closed', async ({ extensionContext, extensionUrl }) => {
  let uploaded: Record<string, unknown> = {};
  await withBrowser(async source => {
    const a = await source.newPage();
    await a.goto(await loadExtension(source, true));
    await a.getByRole('button', { name: '设置', exact: true }).click();
    await a.getByRole('button', { name: '导入与备份', exact: true }).click();
    const importOpened = source.waitForEvent('page');
    await a.getByRole('link', { name: '导入密钥', exact: true }).click();
    const importPage = await importOpened;
    await importPage.getByLabel('密钥文件', { exact: true }).setInputFiles({
      name: 'offline-source.txt', mimeType: 'text/plain',
      buffer: Buffer.from('otpauth://totp/OfflineSource?secret=AAAAAAAAAAAAAAAA'),
    });
    await importPage.getByRole('button', { name: '合并导入', exact: true }).click();
    await expect(entry(importPage, 'OfflineSource · OfflineSource')).toBeVisible();
    await enable(importPage);
    uploaded = await records(importPage);
  });
  // Source context and worker are now destroyed: no enrollment reply is possible.
  const b = await extensionContext.newPage();
  await b.goto(extensionUrl);
  await deliver(b, uploaded);
  await expect(entry(b, 'OfflineSource · OfflineSource')).toBeVisible();
  await expect(entry(b, 'OfflineSource · OfflineSource')).toHaveAccessibleDescription(/^验证码 \d{6}$/);
  await b.reload();
  await expect(entry(b, 'OfflineSource · OfflineSource')).toBeVisible();
});

test('existing keys require opt-in and merge without an origin-device reply', async ({ extensionContext, extensionUrl }) => {
  let uploaded: Record<string, unknown> = {};
  await withBrowser(async source => {
    const a = await source.newPage();
    await a.goto(await loadExtension(source, true));
    await add(a, 'RemoteOnly', 'A');
    await enable(a);
    uploaded = await records(a);
  });
  const b = await extensionContext.newPage();
  await b.goto(extensionUrl);
  await add(b, 'LocalOnly', 'B');
  await deliver(b, uploaded);
  await preferences(b);
  await expect(toggle(b)).not.toBeChecked();
  await expect(b.locator('#sync-status')).toContainText('本机同步已关闭');
  expect(await records(b)).toEqual(uploaded);
  await back(b);
  await expect(entry(b, 'RemoteOnly')).toHaveCount(0);
  await expect(entry(b, 'LocalOnly')).toBeVisible();
  await enable(b);
  await back(b);
  await expect(entry(b, 'RemoteOnly')).toBeVisible();
  await expect(entry(b, 'LocalOnly')).toBeVisible();
});

test('a partial multi-record update cannot replace local keys and completes after the missing chunk arrives', async ({ extensionContext, extensionUrl }) => {
  let uploaded: Record<string, unknown> = {};
  await withBrowser(async source => {
    const a = await source.newPage();
    await a.goto(await loadExtension(source, true) + '?import=1');
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    const lines = Array.from({ length: 24 }, (_, index) =>
      'otpauth://totp/Remote' + index + 'W'.repeat(170) + '?secret=' + 'A'.repeat(15) + alphabet[index]);
    await a.getByLabel('密钥文件', { exact: true }).setInputFiles({
      name: 'multiple.txt', mimeType: 'text/plain', buffer: Buffer.from(lines.join('\n')),
    });
    await a.getByRole('button', { name: '合并导入', exact: true }).click();
    await expect(a.getByRole('listitem')).toHaveCount(24);
    await enable(a);
    uploaded = await records(a);
  });
  const pieces = Object.entries(uploaded).filter(([key]) => key.startsWith('as:'));
  expect(pieces.length).toBeGreaterThan(1);
  const b = await extensionContext.newPage();
  await b.goto(extensionUrl);
  await add(b, 'Unchanged local key', '7');
  await enable(b);
  const before = await records(b);
  await back(b);
  const [missing, ...partial] = pieces;
  await deliver(b, Object.fromEntries(partial));
  await preferences(b);
  await expect(b.locator('#sync-status')).toContainText('尚未接收完整');
  for (const [key, value] of Object.entries(before)) expect((await records(b))[key]).toEqual(value);
  await back(b);
  await expect(b.getByRole('listitem')).toHaveCount(1);
  await expect(entry(b, 'Unchanged local key')).toBeVisible();
  await deliver(b, Object.fromEntries([missing!]));
  await expect(b.getByRole('listitem')).toHaveCount(25);
  await expect(entry(b, 'Unchanged local key')).toBeVisible();
});

test('the previous sync consent cannot resume uploads until the new notice is accepted', async ({ extensionContext, extensionUrl }) => {
  const page = await extensionContext.newPage();
  await page.goto(extensionUrl);
  await add(page, 'RetainedLocal', 'A');
  await page.evaluate(async () => {
    localStorage.setItem('auri-data-use-consent', '2026-12-17-browser-sync');
    await Reflect.get(window, 'chrome').storage.local.set({
      'auri-browser-sync': { consent: '2026-12-17-browser-sync', mode: 'on', state: 'ready' },
    });
  });
  await page.reload();
  await expect(page.getByRole('heading', { name: '了解 Auri 如何处理数据' })).toBeVisible();
  await expect(page.getByText('浏览器同步：同步副本不经 Auri 额外加密', { exact: true })).toBeVisible();
  await page.evaluate(() => Reflect.get(window, 'chrome').runtime.sendMessage({ sync: 'changed' }));
  expect(await records(page)).toEqual({});
  await expect(entry(page, 'RetainedLocal')).toHaveCount(0);
  await page.getByRole('checkbox', { name: /同意继续使用/ }).check();
  await page.getByRole('button', { name: '我已了解并继续' }).click();
  await expect(entry(page, 'RetainedLocal')).toBeVisible();
  await preferences(page);
  await expect(toggle(page)).toBeChecked();
  await expect(page.locator('#sync-status')).toContainText('已写入浏览器同步区');
  expect(Object.keys(await records(page)).length).toBeGreaterThan(0);
});

test('an approved fresh profile joins, receives settings and merges offline additions in both directions', async ({ extensionContext, extensionUrl }, testInfo) => {
  const a = await extensionContext.newPage();
  await a.goto(extensionUrl);
  await add(a, 'First', 'A');
  await preferences(a);
  await a.getByLabel('外观主题').selectOption('dark');
  await a.getByLabel('紧凑排列').check();
  await a.getByLabel('自动筛选当前网站', { exact: true }).uncheck();
  await expect(toggle(a)).not.toBeChecked();
  expect(await records(a)).toEqual({});
  await toggle(a).click();
  await a.getByRole('dialog', { name: '开启浏览器同步？' }).getByRole('button', { name: '开启同步', exact: true }).click();
  await expect(a.getByText(/已写入浏览器同步区/)).toBeVisible();
  const initial = await records(a);
  expect(Object.keys(initial).some(key => key.startsWith('as:'))).toBe(true);
  expect(JSON.stringify(initial)).toContain('First');
  expect(JSON.stringify(initial)).toContain('AAAAAAAAAAAAAAAA');
  expect(JSON.stringify(initial)).toContain('example.test');
  await back(a);
  await withBrowser(async context => {
    const b = await context.newPage();
    await b.goto(await loadExtension(context, false));
    await deliver(b, initial);
    await expect(b.getByRole('heading', { name: '了解 Auri 如何处理数据' })).toBeVisible();
    expect(await records(b)).toEqual(initial);
    await b.getByRole('checkbox', { name: /同意继续使用/ }).check();
    await b.getByRole('button', { name: '我已了解并继续' }).click();
    await expect(entry(b, 'First')).toBeVisible();
    await expect(b.locator('html')).toHaveAttribute('data-theme', 'dark');
    await preferences(b);
    await expect(toggle(b)).toBeChecked();
    await expect(b.getByLabel('紧凑排列')).toBeChecked();
    await expect(b.getByLabel('自动筛选当前网站', { exact: true })).not.toBeChecked();
    await b.setViewportSize({ width: 320, height: 560 });
    expect(await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await b.screenshot({ path: testInfo.outputPath('browser-sync.png') });
    const joined = await records(b);
    await deliver(a, joined);
    await b.getByLabel('外观主题').selectOption('light');
    await deliver(a, await published(b, joined));
    await expect(a.locator('html')).toHaveAttribute('data-theme', 'light');
    await back(b);
    const baseline = await records(b);
    await Promise.all([add(a, 'Second', 'B'), add(b, 'Third', 'C')]);
    const [aEdit, bEdit] = await Promise.all([published(a, baseline), published(b, baseline)]);
    await Promise.all([deliver(a, bEdit), deliver(b, aEdit)]);
    await expect(entry(a, 'Third')).toBeVisible();
    await expect(entry(b, 'Second')).toBeVisible();
    const merged = await records(a);
    await a.getByRole('button', { name: '设置', exact: true }).click();
    await a.getByLabel('选择密钥', { exact: true }).selectOption({ label: 'First' });
    await expect(a.getByLabel('网站域名', { exact: true })).toHaveValue('*.example.test');
    await a.getByLabel('密钥名称', { exact: true }).fill('Renamed');
    await a.getByRole('button', { name: '保存修改' }).click();
    await deliver(b, await published(a, merged));
    await expect(entry(b, 'Renamed')).toBeVisible();
    const changed = await records(a);
    await a.getByRole('button', { name: '删除此密钥' }).click();
    await a.getByRole('dialog').getByRole('button', { name: '确认', exact: true }).click();
    await deliver(b, await published(a, changed));
    await expect(entry(b, 'Renamed')).toHaveCount(0);
    await preferences(b);
    await toggle(b).click();
    await expect(b.getByText(/本机同步已关闭/)).toBeVisible();
    await back(b);
    await add(b, 'Local only', 'D');
    await b.reload();
    await expect(entry(b, 'Local only')).toBeVisible();
    expect(await records(b)).toEqual(await records(a));
    await a.evaluate(() => Reflect.get(window, 'chrome').storage.sync.clear());
    await back(a);
    await preferences(a);
    await expect(a.getByText(/已暂停上传/)).toBeVisible();
    expect(await records(a)).toEqual({});
    await back(a);
    await expect(entry(a, 'Second')).toBeVisible();
    await expect(entry(a, 'Third')).toBeVisible();
  });
});
