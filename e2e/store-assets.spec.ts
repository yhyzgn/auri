import { test, expect, openAction } from './fixtures';
import type { BrowserContext, Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

async function addSyntheticAccount(page: Page, issuer: string, label: string, fixture: string, eightDigits = false) {
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByRole('button', { name: '添加密钥', exact: true }).click();
  await page.getByLabel('密钥名称', { exact: true }).fill(issuer);
  await page.getByLabel('备注（可选）', { exact: true }).fill(label);
  await page.getByLabel('设置密钥（Base32）', { exact: true }).fill(fixture.repeat(16));
  if (eightDigits) {
    await page.getByText('验证参数', { exact: true }).click();
    await page.getByLabel('位数', { exact: true }).selectOption('8');
    await page.getByLabel('周期（秒）', { exact: true }).fill('60');
  }
  await page.getByRole('button', { name: '保存密钥', exact: true }).click();
  await expect(page.getByText('密钥已保存。', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '返回密钥', exact: true }).click();
  await expect(page.getByRole('button', { name: `填充 ${issuer} · ${label} 的验证码`, exact: true })).toHaveAccessibleDescription(eightDigits ? /^验证码 \d{8}$/ : /^验证码 \d{6}$/);
}

async function qrSite(context: BrowserContext) {
  await context.route('https://store.auri.test/**', route => {
    if (new URL(route.request().url()).pathname === '/totp.png') {
      return route.fulfill({ path: resolve('e2e/qr-fixtures/totp.png'), contentType: 'image/png' });
    }
    return route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html><head><meta charset="UTF-8"><title>Auri QR fixture</title></head><body style="margin:0;background:#fff;color:#1d3533"><h1 style="margin:20px 60px">Two-step setup</h1><img alt="Synthetic setup QR" src="/totp.png" width="280" height="280" style="position:absolute;left:60px;top:230px"></body></html>',
    });
  });
  const site = await context.newPage();
  await site.goto('https://store.auri.test/setup');
  await expect(site.getByAltText('Synthetic setup QR')).toBeVisible();
  return site;
}

async function selectQr(site: Page) {
  await expect(site.locator('[data-auri-qr-selection]')).toBeAttached();
  await site.mouse.move(45, 215);
  await site.mouse.down();
  await site.mouse.move(355, 525, { steps: 8 });
  await site.mouse.up();
  await expect(site.locator('[data-auri-qr-selection]')).toHaveCount(0);
}

test('generates durable store screenshots from the real extension UI', async ({ extensionContext, extensionUrl }) => {
  const output = resolve('store-assets', process.env.AURI_BROWSER === 'edge' ? 'edge' : 'google');
  await mkdir(output, { recursive: true });

  const home = await extensionContext.newPage();
  await home.setViewportSize({ width: 1280, height: 800 });
  await home.goto(extensionUrl);
  await addSyntheticAccount(home, '星河邮箱', '个人', 'A');
  await addSyntheticAccount(home, 'Northwind', '设计团队', 'B', true);
  await addSyntheticAccount(home, 'Store Demo', 'Public fixture', 'C');
  await addSyntheticAccount(home, '云端相册', '家庭共享', 'D');
  await home.screenshot({ path: resolve(output, 'home.png') });

  await home.getByRole('button', { name: '设置', exact: true }).click();
  await home.getByRole('button', { name: '偏好设置', exact: true }).click();
  await home.getByLabel('外观主题', { exact: true }).selectOption('dark');
  await home.getByRole('button', { name: '导入与备份', exact: true }).click();
  await expect(home.getByRole('heading', { name: '导入密钥', exact: true })).toBeVisible();
  await expect(home.getByRole('link', { name: '导入密钥', exact: true })).toBeVisible();
  await expect(home.getByRole('link', { name: '恢复备份', exact: true })).toBeVisible();
  await expect(home.getByRole('link', { name: '远程备份', exact: true })).toBeVisible();
  await expect(home.getByRole('button', { name: '导出 TXT', exact: true })).toBeEnabled();
  await expect(home.getByRole('button', { name: '导出 JSON', exact: true })).toBeEnabled();
  await home.screenshot({ path: resolve(output, 'settings.png') });

  const site = await qrSite(extensionContext);
  const popup = await openAction(extensionContext, site, extensionUrl);
  await popup.getByRole('button', { name: '设置', exact: true }).click();
  await popup.getByRole('button', { name: '添加密钥', exact: true }).click();
  const opened = extensionContext.waitForEvent('page');
  await popup.getByRole('button', { name: '从网页框选二维码', exact: true }).click();
  const scan = await opened;
  await scan.waitForURL(/\/scan\.html\?tab=\d+$/);
  await expect(scan.getByRole('heading', { name: '从网页框选二维码', exact: true })).toBeVisible();
  await selectQr(site);
  await expect(scan.getByRole('heading', { name: '确认添加密钥', exact: true })).toBeVisible();
  await scan.setViewportSize({ width: 1280, height: 800 });
  await scan.screenshot({ path: resolve(output, 'qr.png') });
});
