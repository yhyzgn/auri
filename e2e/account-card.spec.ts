import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';

async function importCards(page: Page, extensionUrl: string) {
  await page.goto(`${extensionUrl}?import=1`);
  await page.getByLabel('密钥文本文件', { exact: true }).setInputFiles({
    name: 'cards.txt', mimeType: 'text/plain', buffer: Buffer.from([
      'otpauth://totp/GitHub:fixture?issuer=GitHub&secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&period=30',
      'otpauth://totp/Google:fixture?issuer=Google&secret=JBSWY3DPEHPK3PXP&period=1',
      'otpauth://totp/Microsoft:fixture?issuer=Microsoft&secret=JBSWY3DPEHPK3PXP&period=300',
      'otpauth://totp/Private:fixture?issuer=Private&secret=JBSWY3DPEHPK3PXP&period=30',
    ].join('\n')),
  });
  await page.getByRole('button', { name: '导入', exact: true }).click();
  await expect(page.locator('.account-card')).toHaveCount(4);
}

const card = (page: Page, issuer: string) => page.locator('.account-card').filter({ has: page.getByRole('heading', { name: issuer, exact: true }) });

test('loads direct site favicons only for configured domains and retains fallback on failures', async ({ extensionContext, extensionUrl }, testInfo) => {
  const page = await extensionContext.newPage();
  const external: { url: string; referrer: string | undefined }[] = [];
  // Chromium extension images need direct CDP interception; context.route aborts them before dispatch.
  const cdp = await extensionContext.newCDPSession(page);
  await cdp.send('Fetch.enable', { patterns: [{ urlPattern: 'https://*', resourceType: 'Image' }] });
  cdp.on('Fetch.requestPaused', async ({ requestId, request }) => {
    external.push({ url: request.url, referrer: request.headers.Referer ?? request.headers.referer });
    if (request.url === 'https://github.com/favicon.ico') {
      await cdp.send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'image/svg+xml' }],
        body: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><rect width="24" height="24" fill="teal"/></svg>').toString('base64') });
    } else if (request.url === 'https://microsoft.com/favicon.ico') {
      await cdp.send('Fetch.fulfillRequest', { requestId, responseCode: 200, body: Buffer.from('not an image').toString('base64') });
    } else {
      await cdp.send('Fetch.failRequest', { requestId, errorReason: 'Failed' });
    }
  });
  await importCards(page, extensionUrl);
  await expect(page.locator('.account-avatar img')).toHaveCount(0);
  expect(external).toEqual([]);
  await page.getByRole('button', { name: '设置', exact: true }).click();
  for (const issuer of ['GitHub', 'Google', 'Microsoft']) {
    await page.getByLabel('选择密钥', { exact: true }).selectOption({ label: `${issuer} · fixture` });
    await page.getByLabel('网站域名', { exact: true }).fill(`${issuer.toLowerCase()}.com`);
    await page.getByRole('button', { name: '保存匹配网站', exact: true }).click();
    await expect(page.getByRole('button', { name: '保存匹配网站', exact: true })).toBeEnabled();
  }
  await page.getByRole('button', { name: '返回密钥', exact: true }).click();
  const icon = card(page, 'GitHub').locator('.account-avatar img');
  await expect(icon).toHaveAttribute('src', 'https://github.com/favicon.ico');
  await expect(icon).toHaveAttribute('alt', '');
  await expect(icon).toHaveAttribute('referrerpolicy', 'no-referrer');
  await expect(icon).toHaveAttribute('width', '24');
  await expect(icon).toHaveAttribute('height', '24');
  await expect(icon).toHaveCSS('width', '24px');
  await expect.poll(() => icon.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  for (const issuer of ['Google', 'Microsoft', 'Private']) {
    await expect(card(page, issuer).locator('.account-avatar')).toHaveText(issuer[0]!);
    await expect(card(page, issuer).locator('img')).toHaveCount(0);
  }
  expect(external.map(request => request.url).sort()).toEqual([
    'https://github.com/favicon.ico', 'https://google.com/favicon.ico', 'https://microsoft.com/favicon.ico',
  ]);
  expect(external.every(request => request.referrer === undefined)).toBe(true);
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByRole('button', { name: '偏好设置', exact: true }).click();
  await page.getByLabel('紧凑排列', { exact: true }).check();
  await page.getByLabel('外观主题', { exact: true }).selectOption('dark');
  await page.getByRole('button', { name: '返回密钥', exact: true }).click();
  await expect(card(page, 'GitHub').locator('.account-avatar img')).toHaveCSS('width', '20px');
  await page.screenshot({ path: testInfo.outputPath('account-icons-dark-compact.png'), fullPage: true });
});

test('falls back when a site redirects its favicon to a CSP-blocked HTTP image', async ({ extensionContext, extensionUrl }) => {
  const page = await extensionContext.newPage();
  const violations: string[] = [];
  const cdp = await extensionContext.newCDPSession(page);
  await cdp.send('Log.enable');
  cdp.on('Log.entryAdded', ({ entry }) => {
    if (entry.text.includes('img-src')) violations.push(entry.text);
  });
  await cdp.send('Fetch.enable', { patterns: [{ urlPattern: 'https://blocked.example/*', resourceType: 'Image' }] });
  cdp.on('Fetch.requestPaused', async ({ requestId }) => {
    await cdp.send('Fetch.fulfillRequest', { requestId, responseCode: 302, responseHeaders: [{ name: 'Location', value: 'http://blocked.example/favicon.ico' }] });
  });
  await importCards(page, extensionUrl);
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByLabel('选择密钥', { exact: true }).selectOption({ label: 'Private · fixture' });
  await page.getByLabel('网站域名', { exact: true }).fill('blocked.example');
  await page.getByRole('button', { name: '保存匹配网站', exact: true }).click();
  await expect(page.getByRole('button', { name: '保存匹配网站', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: '返回密钥', exact: true }).click();
  await expect.poll(() => violations.length).toBeGreaterThan(0);
  await expect(card(page, 'Private').locator('.account-avatar')).toHaveText('P');
  await expect(card(page, 'Private').locator('img')).toHaveCount(0);
});

test('animates between clock ticks, shows short-period colors and respects reduced motion and OTP boundaries', async ({ extensionContext, extensionUrl }, testInfo) => {
  const page = await extensionContext.newPage();
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' });
  await importCards(page, extensionUrl);
  const github = card(page, 'GitHub');
  const samples = await github.locator('.countdown-value').evaluate(async ring => {
    const offsets: number[] = [];
    const styles: (string | null)[] = [];
    for (let frame = 0; frame < 12; frame += 1) {
      offsets.push(parseFloat(getComputedStyle(ring).strokeDashoffset));
      const { promise, resolve } = Promise.withResolvers<number>();
      requestAnimationFrame(resolve);
      await promise;
      styles.push(ring.getAttribute('style'));
    }
    return { offsets, styles };
  });
  expect(new Set(samples.offsets).size).toBeGreaterThan(6);
  expect(new Set(samples.styles).size).toBeLessThan(4);
  const colors = await card(page, 'Google').locator('.countdown').evaluate(async element => {
    const observed = new Set<string>();
    const until = performance.now() + 1200;
    while (performance.now() < until) {
      const { promise, resolve } = Promise.withResolvers<number>();
      requestAnimationFrame(resolve);
      await promise;
      observed.add(getComputedStyle(element).color);
    }
    return [...observed];
  });
  expect(colors).toEqual(expect.arrayContaining(['rgb(21, 86, 77)', 'rgb(163, 75, 11)', 'rgb(143, 48, 43)']));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(() => github.locator('.countdown').evaluate(element => element.getAnimations({ subtree: true }).length)).toBe(0);
  await page.clock.setFixedTime(new Date(20_000));
  await expect(github.locator('.countdown')).toHaveAttribute('data-tone', 'warning');
  await expect(github.locator('.countdown')).toHaveCSS('color', 'rgb(163, 75, 11)');
  await expect(github.getByRole('button')).toHaveAccessibleDescription('验证码 755224');
  await page.clock.setFixedTime(new Date(29_125));
  await expect(github.locator('.countdown')).toHaveAttribute('data-tone', 'ending');
  await expect(github.locator('.countdown')).toHaveCSS('color', 'rgb(143, 48, 43)');
  await expect(github.locator('.countdown .sr-only')).toHaveText('1 秒后更新');
  expect(await github.locator('.countdown-value').evaluate(ring => parseFloat(getComputedStyle(ring).strokeDashoffset))).toBeCloseTo(97.0833, 3);
  await page.clock.setFixedTime(new Date(30_000));
  await expect(github.locator('.countdown')).toHaveAttribute('data-tone', 'normal');
  await expect(github.locator('.countdown .sr-only')).toHaveText('30 秒后更新');
  await expect(github.getByRole('button')).toHaveAccessibleDescription('验证码 287082');
  await page.screenshot({ path: testInfo.outputPath('account-countdown-reduced-motion.png'), fullPage: true });
});
