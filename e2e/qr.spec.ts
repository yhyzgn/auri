import { test, expect, openAction } from './fixtures';
import type { BrowserContext, Page } from '@playwright/test';
import { resolve } from 'node:path';

async function qrSite(context: BrowserContext, fixture?: string, scrollAfterSelection = false) {
  await context.route('https://qr.auri.test/**', route => {
    if (route.request().url().endsWith('/qr.png') && fixture) {
      return route.fulfill({ path: resolve(`e2e/qr-fixtures/${fixture}.png`), contentType: 'image/png' });
    }
    const scroll = scrollAfterSelection ? `<script>document.body.style.minHeight='2000px';const observer=new MutationObserver(records=>{if(records.some(record=>[...record.removedNodes].some(node=>node instanceof Element&&node.hasAttribute('data-auri-qr-selection')))){observer.disconnect();requestAnimationFrame(()=>requestAnimationFrame(()=>scrollTo(0,120)));}});observer.observe(document.documentElement,{childList:true});</script>` : '';
    return route.fulfill({ contentType: 'text/html', body: `<!doctype html><html><head><meta charset="UTF-8"><title>Synthetic QR fixture</title></head><body style="margin:0;background:white;color:black"><h1>Two-step setup fixture</h1><button onclick="this.textContent='页面可操作'">页面按钮</button>${fixture ? '<img alt="Synthetic setup QR" src="/qr.png" width="280" height="280" style="position:absolute;left:60px;top:230px">' : '<p>No QR code on this page.</p>'}${scroll}</body></html>` });
  });
  const site = await context.newPage();
  await site.goto('https://qr.auri.test/setup');
  if (fixture) await expect(site.getByAltText('Synthetic setup QR')).toBeVisible();
  return site;
}

async function startScan(context: BrowserContext, site: Page, extensionUrl: string) {
  const popup = await openAction(context, site, extensionUrl);
  await popup.getByRole('button', { name: '设置', exact: true }).click();
  await popup.getByRole('button', { name: '添加密钥', exact: true }).click();
  const opened = context.waitForEvent('page');
  await popup.getByRole('button', { name: '从网页框选二维码', exact: true }).click();
  const scan = await opened;
  await scan.waitForURL(/\/scan\.html\?tab=\d+$/);
  await expect(site.locator('[data-auri-qr-selection]')).toBeAttached();
  return scan;
}

async function selectQr(site: Page, backwards = false) {
  await site.mouse.move(backwards ? 355 : 45, backwards ? 525 : 215);
  await site.mouse.down();
  await site.mouse.move(backwards ? 45 : 355, backwards ? 215 : 525, { steps: 8 });
  await site.mouse.up();
  await expect(site.locator('[data-auri-qr-selection]')).toHaveCount(0);
}

async function selectQrWithKeyboard(site: Page) {
  for (let i = 0; i < 16; i++) await site.keyboard.press('Shift+ArrowLeft');
  for (let i = 0; i < 11; i++) await site.keyboard.press('Shift+ArrowUp');
  await site.keyboard.press('Enter');
  for (let i = 0; i < 30; i++) await site.keyboard.press('Shift+ArrowRight');
  for (let i = 0; i < 30; i++) await site.keyboard.press('Shift+ArrowDown');
  await site.keyboard.press('Enter');
  await expect(site.locator('[data-auri-qr-selection]')).toHaveCount(0);
}

async function localKeys(context: BrowserContext, extensionUrl: string) {
  const page = await context.newPage();
  await page.goto(extensionUrl);
  return page;
}

test('removes input, select and textarea outer focus rings globally in both themes', async ({ extensionContext, extensionUrl }, testInfo) => {
  const page = await extensionContext.newPage();
  await page.goto(extensionUrl);
  await page.getByRole('button', { name: '设置', exact: true }).click();
  for (const theme of ['light', 'dark']) {
    await page.getByRole('button', { name: '偏好设置', exact: true }).click();
    const themeSelect = page.getByLabel('外观主题', { exact: true });
    await themeSelect.selectOption(theme);
    await themeSelect.focus();
    await expect(themeSelect).toHaveCSS('outline-style', 'none');
    await expect(themeSelect).toHaveCSS('box-shadow', 'none');
    await page.getByRole('button', { name: '密钥管理', exact: true }).click();
    await page.getByRole('button', { name: '添加密钥', exact: true }).click();
    const accent = await page.getByRole('button', { name: '从网页框选二维码', exact: true }).evaluate(element => getComputedStyle(element).color);
    await expect(page.getByLabel('算法', { exact: true })).toBeHidden();
    await page.getByText('验证参数', { exact: true }).click();
    for (const name of ['密钥名称', '备注（可选）', '设置密钥（Base32）', '算法', '位数', '周期（秒）', '匹配网站（可选）']) {
      const control = page.getByLabel(name, { exact: true });
      await control.focus();
      await expect(control).toBeFocused();
      await expect(control).toHaveCSS('outline-style', 'none');
      await expect(control).toHaveCSS('box-shadow', 'none');
      await expect(control).toHaveCSS('border-top-color', accent);
    }
    await page.getByLabel('密钥名称', { exact: true }).focus();
    await page.screenshot({ path: testInfo.outputPath(`add-no-input-ring-${theme}.png`), fullPage: true });
    await page.getByRole('button', { name: '返回设置', exact: true }).click();
  }
  await page.goto(`${extensionUrl}?import=1`);
  const file = page.getByLabel('密钥文件', { exact: true });
  await file.focus();
  await expect(file).toHaveCSS('outline-style', 'none');
  await expect(file).toHaveCSS('box-shadow', 'none');
  await page.emulateMedia({ forcedColors: 'active' });
  await expect(file).toHaveCSS('border-top-style', 'dashed');
  await expect(file).toHaveCSS('outline-style', 'none');
});

test('scans selected webpage pixels at high DPI and saves only on confirmation without duplicates', async ({ extensionContext, extensionUrl }, testInfo) => {
  const errors: string[] = [];
  extensionContext.on('weberror', error => errors.push(error.error().message));
  const site = await qrSite(extensionContext, 'totp');
  const cdp = await extensionContext.newCDPSession(site);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 420, height: 660, deviceScaleFactor: 2, mobile: false });
  const scan = await startScan(extensionContext, site, extensionUrl);
  await selectQr(site, true);
  await expect(scan.getByRole('button', { name: '保存密钥', exact: true })).toBeVisible();
  await expect(scan.getByText('QrFixture', { exact: true })).toBeVisible();
  await scan.screenshot({ path: testInfo.outputPath('qr-confirmation.png'), fullPage: true });
  let keys = await localKeys(extensionContext, extensionUrl);
  await expect(keys.getByRole('heading', { name: '还没有本地密钥', exact: true })).toBeVisible();
  await keys.close();
  await scan.getByRole('button', { name: '保存密钥', exact: true }).click();
  keys = await localKeys(extensionContext, extensionUrl);
  const account = keys.getByRole('listitem');
  await expect(account).toHaveCount(1);
  await expect(keys.getByRole('button', { name: '填充 QrFixture · synthetic 的验证码', exact: true })).toBeVisible();
  await expect(account.locator('.otp-code')).toHaveText(/^\d{8}$/);
  await keys.close();
  const again = await startScan(extensionContext, site, extensionUrl);
  await selectQrWithKeyboard(site);
  await expect(again.getByRole('button', { name: '保存密钥', exact: true })).toBeVisible();
  await again.getByRole('button', { name: '保存密钥', exact: true }).click();
  await expect(again.getByRole('status')).toContainText(/重复|已存在|跳过/);
  keys = await localKeys(extensionContext, extensionUrl);
  await expect(keys.getByRole('listitem')).toHaveCount(1);
  expect(errors).toEqual([]);
  await cdp.detach();
});

test('cancels webpage selection and reports blank selections without saving', async ({ extensionContext, extensionUrl }) => {
  const site = await qrSite(extensionContext);
  const scan = await startScan(extensionContext, site, extensionUrl);
  await site.keyboard.press('Escape');
  await expect(site.locator('[data-auri-qr-selection]')).toHaveCount(0);
  await expect(scan.getByRole('status')).toContainText(/取消/);
  await scan.getByRole('button', { name: '重新框选二维码', exact: true }).click();
  await expect(site.locator('[data-auri-qr-selection]')).toBeAttached();
  await selectQr(site);
  await expect(scan.getByRole('alert')).toBeVisible();
  await expect(scan.getByRole('button', { name: '保存密钥', exact: true })).toHaveCount(0);
  const keys = await localKeys(extensionContext, extensionUrl);
  await expect(keys.getByRole('heading', { name: '还没有本地密钥', exact: true })).toBeVisible();
});

test('rejects non-authentication QR codes without navigating or exposing decoded data', async ({ extensionContext, extensionUrl }) => {
  const site = await qrSite(extensionContext, 'not-totp');
  const scan = await startScan(extensionContext, site, extensionUrl);
  await selectQr(site);
  await expect(scan.getByRole('alert')).toBeVisible();
  await expect(scan.getByRole('alert')).not.toContainText('https://example.test/not-a-totp-key');
  await expect(site).toHaveURL('https://qr.auri.test/setup');
  await expect(scan.getByRole('button', { name: '保存密钥', exact: true })).toHaveCount(0);
  const keys = await localKeys(extensionContext, extensionUrl);
  await expect(keys.getByRole('heading', { name: '还没有本地密钥', exact: true })).toBeVisible();
});

test('releases webpage input when a pending scanner closes with another scanner still open', async ({ extensionContext, extensionUrl }) => {
  const site = await qrSite(extensionContext);
  const first = await startScan(extensionContext, site, extensionUrl);
  const cdp = await extensionContext.browser()!.newBrowserCDPSession();
  const opened = extensionContext.waitForEvent('page');
  await cdp.send('Target.createTarget', { url: 'https://qr.auri.test/other', newWindow: true });
  const other = await opened;
  await other.waitForURL('https://qr.auri.test/other');
  const second = await startScan(extensionContext, other, extensionUrl);
  await expect(site.locator('[data-auri-qr-selection]')).toBeAttached();
  await second.close();
  await expect(other.locator('[data-auri-qr-selection]')).toHaveCount(0);
  await other.getByRole('button', { name: '页面按钮', exact: true }).click();
  await expect(other.getByRole('button', { name: '页面可操作', exact: true })).toBeVisible();
  await expect(site.locator('[data-auri-qr-selection]')).toBeAttached();
  await site.keyboard.press('Escape');
  await expect(first.getByRole('status')).toContainText(/取消/);
  const keys = await localKeys(extensionContext, extensionUrl);
  await expect(keys.getByRole('heading', { name: '还没有本地密钥', exact: true })).toBeVisible();
  await cdp.detach();
});

test('lets a replacement scan finish without its predecessor stealing focus', async ({ extensionContext, extensionUrl }) => {
  const site = await qrSite(extensionContext, 'totp');
  const first = await startScan(extensionContext, site, extensionUrl);
  const second = await startScan(extensionContext, site, extensionUrl);
  await expect(first.getByRole('status')).toContainText('替代');
  await expect(site.locator('[data-auri-qr-selection]')).toBeAttached();
  await selectQr(site);
  await expect(second.getByRole('button', { name: '保存密钥', exact: true })).toBeVisible();
  await expect(second.getByText('QrFixture', { exact: true })).toBeVisible();
});

test('rejects page scrolling after selection but before the first capture inspection', async ({ extensionContext, extensionUrl }) => {
  const site = await qrSite(extensionContext, 'totp', true);
  const scan = await startScan(extensionContext, site, extensionUrl);
  await selectQr(site);
  await expect(scan.getByRole('alert')).toContainText('滚动位置');
  await expect(scan.getByRole('button', { name: '保存密钥', exact: true })).toHaveCount(0);
  const keys = await localKeys(extensionContext, extensionUrl);
  await expect(keys.getByRole('heading', { name: '还没有本地密钥', exact: true })).toBeVisible();
});
