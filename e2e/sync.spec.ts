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

function delta(values: Record<string, unknown>, before: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(values).filter(([k, v]) => JSON.stringify(before[k]) !== JSON.stringify(v)));
}

async function published(page: Page, before: Record<string, unknown>) {
  await expect.poll(async () => Object.keys(delta(await records(page), before)).some(k => k.startsWith('ad:'))).toBe(true);
  return delta(await records(page), before);
}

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
  expect(JSON.stringify(initial)).not.toMatch(/First|example\.test|AAAAAAAAAAAAAAAA|compact|dark/);
  await back(a);
  await withBrowser(async context => {
    const b = await context.newPage();
    await b.goto(await loadExtension(context, false));
    await deliver(b, initial);
    await expect(b.getByRole('heading', { name: '了解 Auri 如何处理数据' })).toBeVisible();
    expect(await records(b)).toEqual(initial);
    await b.getByRole('checkbox', { name: /同意继续使用/ }).check();
    await b.getByRole('button', { name: '我已了解并继续' }).click();
    await expect.poll(async () => Object.keys(await records(b)).filter(k => k.startsWith('ak:'))).toHaveLength(2);
    const request = await records(b);
    await deliver(a, delta(request, initial));
    await expect.poll(async () => Object.keys(await records(a)).filter(k => k.startsWith('aw:'))).toHaveLength(2);
    await deliver(b, delta(await records(a), request));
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
