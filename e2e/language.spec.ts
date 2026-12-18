import { expect, test, openAction } from './fixtures';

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
      await expect(page.locator('#settings-language')).toHaveValue('system');
      await page.screenshot({ path: testInfo.outputPath('preferences.png') });
    });

    test('switches both languages, remembers the choice and returns to browser language', async ({ extensionContext, extensionUrl }) => {
      const page = await extensionContext.newPage();
      await page.goto(extensionUrl);
      await page.getByRole('checkbox').check();
      await page.getByRole('button', { name: /^(Agree and continue|我已了解并继续)$/ }).click();
      await page.getByRole('button', { name: /^(Settings|设置)$/ }).click();
      await page.getByRole('button', { name: /^(Preferences|偏好设置)$/ }).click();
      for (const choice of ['en', 'zh-CN', 'system'] as const) {
        await page.locator('#settings-language').selectOption(choice);
        const expectedLanguage = choice === 'system' ? language : choice;
        const english = expectedLanguage === 'en';
        await expect(page.locator('html')).toHaveAttribute('lang', expectedLanguage);
        await expect(page.getByRole('heading', { name: english ? 'Preferences' : '偏好设置', exact: true })).toBeVisible();
        await expect(page.locator('#settings-language')).toHaveValue(choice);
        await page.reload();
        await expect(page.locator('html')).toHaveAttribute('lang', expectedLanguage);
        await expect(page.locator('#settings-language')).toHaveValue(choice);
        await page.getByRole('button', { name: english ? 'About' : '关于', exact: true }).click();
        await expect(page.getByRole('link', { name: english ? 'Privacy policy' : '隐私政策', exact: true }))
          .toHaveAttribute('href', english ? '/privacy.en.html' : '/privacy.html');
        await page.getByRole('button', { name: english ? 'Preferences' : '偏好设置', exact: true }).click();
      }
      const reopened = await extensionContext.newPage();
      await reopened.goto(`${extensionUrl}?settings=1&section=preferences`);
      await expect(reopened.locator('html')).toHaveAttribute('lang', language);
      await expect(reopened.locator('#settings-language')).toHaveValue('system');
    });

    test('shows all sync consent in a real toolbar popup and blocks sync until confirmed', async ({ extensionContext, extensionUrl }, testInfo) => {
      const site = await extensionContext.newPage();
      await site.goto(extensionUrl);
      await site.getByRole('checkbox').check();
      await site.getByRole('button', { name: /^(Agree and continue|我已了解并继续)$/ }).click();
      await site.route('https://auri-language.test/', route => route.fulfill({ contentType: 'text/html', body: '<title>Sync consent</title>' }));
      await site.goto('https://auri-language.test/');
      const popup = await openAction(extensionContext, site, extensionUrl);
      const cdp = await extensionContext.newCDPSession(popup);
      await cdp.send('Emulation.clearDeviceMetricsOverride');
      await cdp.detach();
      const english = language === 'en';
      await popup.getByRole('button', { name: english ? 'Settings' : '设置', exact: true }).click();
      await popup.getByRole('button', { name: english ? 'Preferences' : '偏好设置', exact: true }).click();
      const toggle = popup.getByRole('checkbox', { name: english ? 'Browser sync' : '浏览器同步', exact: true });
      const dialog = popup.getByRole('dialog', { name: english ? 'Enable browser sync?' : '开启浏览器同步？', exact: true });
      const cancel = dialog.getByRole('button', { name: english ? 'Cancel' : '取消', exact: true });
      const enable = dialog.getByRole('button', { name: english ? 'Enable sync' : '开启同步', exact: true });
      const records = () => popup.evaluate(() => Reflect.get(window, 'chrome').storage.sync.get(null));
      for (const theme of ['light', 'dark']) {
        await popup.locator('#settings-theme').selectOption(theme);
        await toggle.click();
        await expect(dialog).toBeVisible();
        await expect(cancel).toBeFocused();
        await expect(dialog).toContainText(english ? 'Deletions and restores also sync' : '删除和恢复操作也会同步');
        await expect(dialog).toContainText(english ? 'Sync copies have no additional Auri encryption' : '同步副本不经 Auri 额外加密');
        await expect(dialog).toContainText(english ? 'receives readable keys' : '接收可读取的密钥');
        await expect(dialog).toContainText(english ? 'without a response from an existing device' : '无需旧设备响应');
        await expect(dialog).toBeInViewport({ ratio: 1 });
        await expect(enable).toBeInViewport({ ratio: 1 });
        await expect(cancel).toBeInViewport({ ratio: 1 });
        expect(await records()).toEqual({});
        await popup.keyboard.press('Tab');
        await expect(enable).toBeFocused();
        await popup.keyboard.press('Escape');
        await expect(dialog).not.toBeVisible();
        await expect(toggle).not.toBeChecked();
        await expect(toggle).toBeFocused();
        await toggle.click();
        await cancel.click();
        await expect(dialog).not.toBeVisible();
        expect(await records()).toEqual({});
      }
      await toggle.click();
      await popup.screenshot({ path: testInfo.outputPath('sync-consent.png') });
      await enable.click();
      await expect(dialog).not.toBeVisible();
      await expect(toggle).toBeChecked();
      await expect(popup.locator('#sync-status')).toContainText(english ? 'Saved to browser sync storage' : '已写入浏览器同步区');
      await toggle.click();
      await expect(dialog).not.toBeVisible();
      await expect(toggle).not.toBeChecked();
      await popup.close();

      // Chromium action targets cannot resize; exercise shorter viewports in a tab.
      const compact = await extensionContext.newPage();
      await compact.setViewportSize({ width: 320, height: 260 });
      await compact.goto(`${extensionUrl}?settings=1&section=preferences`);
      await compact.getByRole('checkbox', { name: english ? 'Browser sync' : '浏览器同步', exact: true }).click();
      const smallDialog = compact.getByRole('dialog');
      await expect(smallDialog).toBeInViewport({ ratio: 1 });
      for (const button of await smallDialog.getByRole('button').all()) await expect(button).toBeInViewport({ ratio: 1 });
      const copy = smallDialog.locator('.confirmation-copy');
      expect(await copy.evaluate(node => node.scrollHeight > node.clientHeight)).toBe(true);
      await copy.focus();
      await compact.keyboard.press('End');
      await expect.poll(() => copy.evaluate(node => node.scrollTop)).toBeGreaterThan(0);
      await expect.poll(() => copy.evaluate(node => node.lastElementChild!.getBoundingClientRect().bottom <= node.getBoundingClientRect().bottom + 1)).toBe(true);
      expect(await smallDialog.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
      await compact.screenshot({ path: testInfo.outputPath('sync-consent-small.png') });
      await compact.keyboard.press('Escape');
      await expect(smallDialog).not.toBeVisible();
    });
  });
}
