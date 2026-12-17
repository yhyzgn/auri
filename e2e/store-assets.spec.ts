import { test, expect, openAction } from './fixtures';
import type { BrowserContext, Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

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

for (const uiLocale of ['zh-CN', 'en-US']) {
  test.describe(uiLocale, () => {
    test.use({ uiLocale });
    const english = uiLocale === 'en-US';
    const labelFor = (zh: string, en: string) => english ? en : zh;

    async function addSyntheticAccount(page: Page, issuer: string, label: string, fixture: string, eightDigits = false) {
      await page.getByRole('button', { name: labelFor('设置', 'Settings'), exact: true }).click();
      await page.getByRole('button', { name: labelFor('添加密钥', 'Add key'), exact: true }).click();
      await page.getByLabel(labelFor('密钥名称', 'Key name'), { exact: true }).fill(issuer);
      await page.getByLabel(labelFor('备注（可选）', 'Note (optional)'), { exact: true }).fill(label);
      await page.getByLabel(labelFor('设置密钥（Base32）', 'Secret key (Base32)'), { exact: true }).fill(fixture.repeat(16));
      if (eightDigits) {
        await page.getByText(labelFor('验证参数', 'Code settings'), { exact: true }).click();
        await page.getByLabel(labelFor('位数', 'Digits'), { exact: true }).selectOption('8');
        await page.getByLabel(labelFor('周期（秒）', 'Period (s)'), { exact: true }).fill('60');
      }
      await page.getByRole('button', { name: labelFor('保存密钥', 'Save key'), exact: true }).click();
      await expect(page.getByText(labelFor('密钥已保存。', 'Key saved.'), { exact: true })).toBeVisible();
      await page.getByRole('button', { name: labelFor('返回密钥', 'Back to keys'), exact: true }).click();
      const name = labelFor(`填充 ${issuer} · ${label} 的验证码`, `Fill code for ${issuer} · ${label}`);
      const code = new RegExp(`^${labelFor('验证码', 'Code')} [0-9]{${eightDigits ? 8 : 6}}$`);
      await expect(page.getByRole('button', { name, exact: true })).toHaveAccessibleDescription(code);
    }

    test('generates durable store screenshots from the real extension UI', async ({ extensionContext, extensionUrl }) => {
      const output = resolve('store-assets', process.env.AURI_BROWSER === 'edge' ? 'edge' : 'google', english ? 'en' : '');
      await mkdir(output, { recursive: true });

      const home = await extensionContext.newPage();
      await home.setViewportSize({ width: 1280, height: 800 });
      await home.goto(extensionUrl);
      await addSyntheticAccount(home, labelFor('星河邮箱', 'Starlight Mail'), labelFor('个人', 'Personal'), 'A');
      await addSyntheticAccount(home, 'Northwind', labelFor('设计团队', 'Design team'), 'B', true);
      await addSyntheticAccount(home, 'Store Demo', 'Public fixture', 'C');
      await addSyntheticAccount(home, labelFor('云端相册', 'Cloud Photos'), labelFor('家庭共享', 'Family'), 'D');
      await home.screenshot({ path: resolve(output, 'home.png') });

      await home.getByRole('button', { name: labelFor('设置', 'Settings'), exact: true }).click();
      await home.getByRole('button', { name: labelFor('偏好设置', 'Preferences'), exact: true }).click();
      await home.getByLabel(labelFor('外观主题', 'Theme'), { exact: true }).selectOption('dark');
      await home.getByRole('button', { name: labelFor('导入与备份', 'Import & backup'), exact: true }).click();
      await expect(home.getByRole('heading', { name: labelFor('导入密钥', 'Import keys'), exact: true })).toBeVisible();
      await expect(home.getByRole('link', { name: labelFor('导入密钥', 'Import keys'), exact: true })).toBeVisible();
      await expect(home.getByRole('link', { name: labelFor('恢复备份', 'Restore backup'), exact: true })).toBeVisible();
      await expect(home.getByRole('link', { name: labelFor('远程备份', 'Remote backup'), exact: true })).toBeVisible();
      await expect(home.getByRole('button', { name: labelFor('导出 TXT', 'Export TXT'), exact: true })).toBeEnabled();
      await expect(home.getByRole('button', { name: labelFor('导出 JSON', 'Export JSON'), exact: true })).toBeEnabled();
      await home.screenshot({ path: resolve(output, 'settings.png') });

      const site = await qrSite(extensionContext);
      const popup = await openAction(extensionContext, site, extensionUrl);
      await popup.getByRole('button', { name: labelFor('设置', 'Settings'), exact: true }).click();
      await popup.getByRole('button', { name: labelFor('添加密钥', 'Add key'), exact: true }).click();
      const opened = extensionContext.waitForEvent('page');
      await popup.getByRole('button', { name: labelFor('从网页框选二维码', 'Scan QR code on page'), exact: true }).click();
      const scan = await opened;
      await scan.waitForURL(/\/scan\.html\?tab=\d+$/);
      await expect(scan.getByRole('heading', { name: labelFor('从网页框选二维码', 'Scan a QR code on a web page'), exact: true })).toBeVisible();
      await selectQr(site);
      await expect(scan.getByRole('heading', { name: labelFor('确认添加密钥', 'Confirm adding key'), exact: true })).toBeVisible();
      await scan.setViewportSize({ width: 1280, height: 800 });
      await scan.screenshot({ path: resolve(output, 'qr.png') });
    });
  });
}
