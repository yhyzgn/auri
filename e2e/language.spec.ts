import { expect, test } from './fixtures';

for (const [uiLocale, language] of [['zh-CN', 'zh-CN'], ['en-US', 'en'], ['fr-FR', 'en']] as const) {
  test.describe(uiLocale, () => {
    test.use({ uiLocale, dataConsent: false });
    test('uses the installed language for the listing, consent, privacy policy and settings', async ({ extensionContext, extensionUrl }, testInfo) => {
      const page = await extensionContext.newPage();
      await page.setViewportSize({ width: 320, height: 560 });
      await page.goto(extensionUrl);
      const english = language === 'en';
      const manifest = await page.evaluate(() => Reflect.get(window, 'chrome').runtime.getManifest());
      expect(manifest.name).toBe('Auri');
      expect(manifest.description).toContain(english ? 'verification codes' : '两步验证码');
      await expect(page.locator('html')).toHaveAttribute('lang', language);
      await expect(page).toHaveTitle(english ? 'Auri · Verification codes' : 'Auri · 动态验证码');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(english ? 'How Auri handles your data' : '了解 Auri 如何处理数据');
      if (english) {
        await expect(page.locator('body')).not.toContainText(/\p{Script=Han}/u);
        const opened = extensionContext.waitForEvent('page');
        await page.getByRole('link', { name: 'Read the full privacy policy' }).click();
        const policy = await opened;
        await expect(policy.locator('html')).toHaveAttribute('lang', 'en');
        await expect(policy.getByRole('heading', { level: 1 })).toHaveText('Auri Privacy Policy');
        await policy.getByRole('link', { name: '简体中文' }).click();
        await expect(policy.getByRole('heading', { level: 1 })).toHaveText('Auri 隐私政策');
        await policy.close();
      }
      await page.getByRole('checkbox').check();
      await page.getByRole('button', { name: english ? 'Agree and continue' : '我已了解并继续' }).click();
      await page.getByRole('button', { name: english ? 'Settings' : '设置', exact: true }).click();
      const tabs = page.locator('.settings-nav button');
      await expect(tabs).toHaveCount(5);
      for (const tab of await tabs.all()) {
        if (await tab.getAttribute('aria-current') !== 'page') await tab.click();
        if (english) await expect(page.locator('body')).not.toContainText(/\p{Script=Han}/u);
        expect(await page.evaluate(() => [...document.querySelectorAll('.settings-nav button, .settings-content')]
          .filter(item => item.scrollWidth > item.clientWidth + 1).map(item => item.className || item.textContent))).toEqual([]);
      }
      await page.getByRole('button', { name: english ? 'Preferences' : '偏好设置', exact: true }).click();
      await expect(page.getByRole('checkbox', { name: english ? 'Browser sync' : '浏览器同步' })).toBeEnabled();
      await page.screenshot({ path: testInfo.outputPath('preferences.png') });
    });
  });
}
