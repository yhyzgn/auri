import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';

async function importCards(page: Page, extensionUrl: string) {
  await page.goto(`${extensionUrl}?import=1`);
  await page.getByLabel('密钥文件', { exact: true }).setInputFiles({
    name: 'cards.txt', mimeType: 'text/plain', buffer: Buffer.from([
      'otpauth://totp/GitHub:fixture?issuer=GitHub&secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&period=30',
      'otpauth://totp/Google:fixture?issuer=Google&secret=JBSWY3DPEHPK3PXP&period=1',
      'otpauth://totp/Microsoft:fixture?issuer=Microsoft&secret=JBSWY3DPEHPK3PXP&period=300',
      'otpauth://totp/Private:fixture?issuer=Private&secret=JBSWY3DPEHPK3PXP&period=30',
    ].join('\n')),
  });
  await page.getByRole('button', { name: '合并导入', exact: true }).click();
  await expect(page.locator('.account-card')).toHaveCount(4);
}

const card = (page: Page, issuer: string) => page.locator('.account-card').filter({ has: page.getByRole('heading', { name: issuer, exact: true }) });

test('loads curated issuer icons without domain entry, preserves explicit precedence and retains failure diagnostics', async ({ extensionContext, extensionUrl }, testInfo) => {
  const page = await extensionContext.newPage();
  const external: { url: string; referrer: string | undefined; method: string; postData: string | undefined }[] = [];
  // Chromium extension images need direct CDP interception; context.route aborts them before dispatch.
  const cdp = await extensionContext.newCDPSession(page);
  await cdp.send('Fetch.enable', { patterns: [{ urlPattern: 'https://*', resourceType: 'Image' }] });
  cdp.on('Fetch.requestPaused', async ({ requestId, request }) => {
    external.push({ url: request.url, referrer: request.headers.Referer ?? request.headers.referer, method: request.method, postData: request.postData });
    if (request.url === 'https://github.com/favicon.ico' || request.url === 'https://private.test/favicon.ico') {
      await cdp.send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'image/svg+xml' }],
        body: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><rect width="24" height="24" fill="teal"/></svg>').toString('base64') });
    } else if (request.url === 'https://microsoft.com/favicon.ico') {
      await cdp.send('Fetch.fulfillRequest', { requestId, responseCode: 200, body: Buffer.from('not an image').toString('base64') });
    } else {
      await cdp.send('Fetch.failRequest', { requestId, errorReason: 'Failed' });
    }
  });
  await importCards(page, extensionUrl);
  await expect(card(page, 'GitHub').locator('img')).toHaveAttribute('src', 'https://github.com/favicon.ico');
  await expect(card(page, 'Private').locator('.account-avatar')).toHaveAttribute('title', /名称未命中本地站点字典/);
  await expect(card(page, 'GitHub').locator('.account-avatar')).not.toHaveAttribute('tabindex');
  await expect.poll(() => external.length).toBe(3);
  const initialRequests = external.length;
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByText('匹配规则与网站图标', { exact: true }).click();
  await expect(page.getByLabel('网站域名', { exact: true })).toHaveAccessibleDescription(/本地站点字典/);
  await expect(page.getByLabel('网站域名', { exact: true })).toHaveValue('');
  await page.getByLabel('选择密钥', { exact: true }).selectOption({ label: 'GitHub · fixture' });
  await page.getByLabel('网站域名', { exact: true }).fill('*.github.com\ngithub.com');
  await page.getByRole('button', { name: '保存修改', exact: true }).click();
  await expect(page.getByText('修改已保存。', { exact: true })).toBeVisible();
  await page.getByText('匹配规则与网站图标', { exact: true }).click();
  await expect(page.locator('#edit-icon-hint code')).toHaveText('https://github.com/favicon.ico');
  await expect(page.getByLabel('网站域名', { exact: true })).toHaveValue('*.github.com\ngithub.com');
  expect(external).toHaveLength(initialRequests);
  await page.getByRole('button', { name: '返回密钥', exact: true }).click();
  await expect(card(page, 'GitHub').locator('img')).toHaveAttribute('src', 'https://github.com/favicon.ico');
  await page.getByRole('button', { name: '设置', exact: true }).click();
  const beforeSettings = external.length;
  for (const issuer of ['GitHub', 'Google', 'Microsoft']) {
    await page.getByLabel('选择密钥', { exact: true }).selectOption({ label: `${issuer} · fixture` });
    const domain = issuer === 'GitHub' ? 'private.test' : `${issuer.toLowerCase()}.com`;
    await page.getByLabel('网站域名', { exact: true }).fill(domain);
    await page.getByRole('button', { name: '保存修改', exact: true }).click();
    await expect(page.getByRole('button', { name: '保存修改', exact: true })).toBeEnabled();
    await page.getByText('匹配规则与网站图标', { exact: true }).click();
    await expect(page.locator('#edit-icon-hint code')).toHaveText(`https://${domain}/favicon.ico`);
    expect(external).toHaveLength(beforeSettings);
  }
  await page.getByRole('button', { name: '返回密钥', exact: true }).click();
  const icon = card(page, 'GitHub').locator('.account-avatar img');
  await expect(icon).toHaveAttribute('src', 'https://private.test/favicon.ico');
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
  for (const issuer of ['Google', 'Microsoft']) {
    await expect(card(page, issuer).locator('.account-avatar')).toHaveAttribute('title', /网站图标加载失败/);
  }
  expect([...new Set(external.map(request => request.url))].sort()).toEqual([
    'https://github.com/favicon.ico', 'https://google.com/favicon.ico', 'https://microsoft.com/favicon.ico', 'https://private.test/favicon.ico',
  ]);
  expect(external.every(request => request.referrer === undefined)).toBe(true);
  expect(external.every(request => request.method === 'GET' && request.postData === undefined)).toBe(true);
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByRole('button', { name: '偏好设置', exact: true }).click();
  await page.getByLabel('紧凑排列', { exact: true }).check();
  await page.getByLabel('外观主题', { exact: true }).selectOption('dark');
  await page.getByRole('button', { name: '返回密钥', exact: true }).click();
  await expect(card(page, 'GitHub').locator('.account-avatar img')).toHaveCSS('width', '20px');
  await page.screenshot({ path: testInfo.outputPath('account-icons-dark-compact.png'), fullPage: true });
});

test('uses domestic issuer aliases without domains and never selects icons from account labels or composite names', async ({ extensionContext, extensionUrl }) => {
  const page = await extensionContext.newPage();
  const requests: string[] = [];
  const cdp = await extensionContext.newCDPSession(page);
  await cdp.send('Fetch.enable', { patterns: [{ urlPattern: 'https://*', resourceType: 'Image' }] });
  cdp.on('Fetch.requestPaused', async ({ requestId, request }) => {
    requests.push(request.url);
    await cdp.send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'image/svg+xml' }],
      body: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><rect width="24" height="24" fill="teal"/></svg>').toString('base64') });
  });
  await page.goto(`${extensionUrl}?import=1`);
  await page.getByLabel('密钥文件', { exact: true }).setInputFiles({
    name: 'domestic.txt', mimeType: 'text/plain', buffer: Buffer.from(['阿里云', 'WeCom', 'Google Authenticator', 'Private'].map((issuer, index) =>
      `otpauth://totp/${encodeURIComponent(issuer)}:GitHub?issuer=${encodeURIComponent(issuer)}&secret=JBSWY3DPEHPK3PXP&period=${30 + index}`).join('\n')),
  });
  await page.getByRole('button', { name: '合并导入', exact: true }).click();
  await expect(page.locator('.account-card')).toHaveCount(4);
  for (const [issuer, host] of [['阿里云', 'aliyun.com'], ['WeCom', 'work.weixin.qq.com']]) {
    const image = card(page, issuer!).locator('img');
    await expect(image).toHaveAttribute('src', `https://${host}/favicon.ico`);
    await expect.poll(() => image.evaluate(element => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  }
  for (const issuer of ['Private', 'Google Authenticator']) await expect(card(page, issuer).locator('img')).toHaveCount(0);
  expect(requests.sort()).toEqual(['https://aliyun.com/favicon.ico', 'https://work.weixin.qq.com/favicon.ico']);
});

test('falls back when a site redirects its favicon to a CSP-blocked HTTP image', async ({ extensionContext, extensionUrl }) => {
  const page = await extensionContext.newPage();
  const violations: string[] = [];
  const cdp = await extensionContext.newCDPSession(page);
  await cdp.send('Log.enable');
  cdp.on('Log.entryAdded', ({ entry }) => {
    if (entry.text.includes('img-src')) violations.push(entry.text);
  });
  await cdp.send('Fetch.enable', { patterns: [{ urlPattern: 'https://*', resourceType: 'Image' }] });
  cdp.on('Fetch.requestPaused', async ({ requestId, request }) => {
    if (request.url === 'https://blocked.example/favicon.ico') {
      await cdp.send('Fetch.fulfillRequest', { requestId, responseCode: 302, responseHeaders: [{ name: 'Location', value: 'http://blocked.example/favicon.ico' }] });
    } else {
      await cdp.send('Fetch.failRequest', { requestId, errorReason: 'Failed' });
    }
  });
  await importCards(page, extensionUrl);
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByLabel('选择密钥', { exact: true }).selectOption({ label: 'Private · fixture' });
  await page.getByLabel('网站域名', { exact: true }).fill('blocked.example');
  await page.getByRole('button', { name: '保存修改', exact: true }).click();
  await expect(page.getByRole('button', { name: '保存修改', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: '返回密钥', exact: true }).click();
  await expect.poll(() => violations.length).toBeGreaterThan(0);
  await expect(card(page, 'Private').locator('.account-avatar')).toHaveText('P');
  await expect(card(page, 'Private').locator('img')).toHaveCount(0);
});

test('animates between clock ticks, shows short-period colors and respects reduced motion and OTP boundaries', async ({ extensionContext, extensionUrl }, testInfo) => {
  const page = await extensionContext.newPage();
  const cdp = await extensionContext.newCDPSession(page);
  await cdp.send('Fetch.enable', { patterns: [{ urlPattern: 'https://*', resourceType: 'Image' }] });
  cdp.on('Fetch.requestPaused', async ({ requestId }) => { await cdp.send('Fetch.failRequest', { requestId, errorReason: 'Failed' }); });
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
  const codeColor = await github.locator('.code-button').evaluate(button => getComputedStyle(button).color);
  expect(colors).toEqual(expect.arrayContaining([codeColor, 'rgb(163, 75, 11)', 'rgb(143, 48, 43)']));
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
