import { test as base, chromium, expect, type BrowserContext, type Page } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

// Native action popups are Chromium `other` targets, not ordinary tabs.
process.env.PW_CHROMIUM_ATTACH_TO_OTHER = '1';
type AuriFixtures = { extensionContext: BrowserContext; extensionUrl: string };
type AuriOptions = { dataConsent: boolean };
export const test = base.extend<AuriFixtures & AuriOptions>({
  dataConsent: [true, { option: true }],
  extensionContext: async ({}, use) => {
    const profile = await mkdtemp(join(tmpdir(), 'auri-e2e-'));
    const extension = resolve('.output/chrome-mv3');
    const edge = process.env.AURI_BROWSER === 'edge';
    const context = await chromium.launchPersistentContext(profile, {
      executablePath: process.env.AURI_CHROMIUM_PATH,
      channel: 'chromium',
      headless: true,
      ignoreDefaultArgs: ['--hide-scrollbars', ...(edge ? ['--disable-extensions'] : [])],
      viewport: { width: 420, height: 660 },
      acceptDownloads: true,
      args: [
        ...(edge ? ['--enable-unsafe-extension-debugging'] : [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`]),
      ],
    });
    try {
      await use(context);
    } finally {
      await context.close();
      await rm(profile, { recursive: true, force: true });
    }
  },
  extensionUrl: async ({ extensionContext, dataConsent }, use) => {
    const extension = resolve('.output/chrome-mv3');
    let id: string | null = null;
    if (process.env.AURI_BROWSER === 'edge') {
      const cdp = await extensionContext.browser()!.newBrowserCDPSession();
      try {
        const result = await cdp.send('Extensions.loadUnpacked', { path: extension });
        if (result && typeof result === 'object' && 'id' in result && typeof result.id === 'string') id = result.id;
      } finally { await cdp.detach(); }
    } else {
      const manager = await extensionContext.newPage();
      await manager.goto('chrome://extensions');
      const item = manager.locator('extensions-item').filter({ hasText: 'Auri' });
      await expect(item).toHaveCount(1);
      id = await item.getAttribute('id');
      await manager.close();
    }
    expect(id).toMatch(/^[a-p]{32}$/);
    const url = `chrome-extension://${id}/popup.html`;
    const consentPage = await extensionContext.newPage();
    try {
      await consentPage.goto(url);
      if (dataConsent) {
        await consentPage.getByRole('checkbox', { name: '我已了解本地加密的保护范围和明文导出风险，同意继续使用 Auri。', exact: true }).check();
        await consentPage.getByRole('button', { name: '我已了解并继续', exact: true }).click();
        await expect(consentPage.getByRole('button', { name: '设置', exact: true })).toBeVisible();
      }
    } finally {
      await consentPage.close();
    }
    await use(url);
  },
});

export { expect };
// Trigger the real toolbar action: opening popup.html as a tab does not grant activeTab.
export async function openAction(context: BrowserContext, site: Page, extensionUrl: string) {
  await site.bringToFront();
  const cdp = await context.browser()!.newBrowserCDPSession();
  try {
    const { targetInfos } = await cdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
    const target = targetInfos.find((info: { url: string }) => info.url === site.url());
    expect(target, 'current website tab target').toBeDefined();
    const opened = context.waitForEvent('page');
    await cdp.send('Extensions.triggerAction', { id: new URL(extensionUrl).hostname, targetId: target!.targetId });
    const popup = await opened;
    await popup.waitForURL(extensionUrl);
    return popup;
  } finally { await cdp.detach(); }
}
