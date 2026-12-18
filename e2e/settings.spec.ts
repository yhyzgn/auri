import { writeFile } from 'node:fs/promises';
import { test, expect, openAction } from './fixtures';
import type { Page } from '@playwright/test';
import { fillOtpInput } from '../lib/fill';

async function add(page: Page, label: string, domains = '') {
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByRole('button', { name: '添加密钥', exact: true }).click();
  await page.getByLabel('密钥名称', { exact: true }).fill('Synthetic');
  await page.getByLabel('备注（可选）', { exact: true }).fill(label);
  await page.getByLabel('设置密钥（Base32）', { exact: true }).fill('JBSWY3DPEHPK3PXP');
  await page.getByLabel('匹配网站（可选）', { exact: true }).fill(domains);
  await page.getByRole('button', { name: '保存密钥', exact: true }).click();
  await expect(page.getByText('密钥已保存。', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '返回密钥', exact: true }).click();
  await expect(page.getByRole('button', { name: `填充 Synthetic${label ? ` · ${label}` : ''} 的验证码`, exact: true })).toBeVisible();
}

test('keeps the real action popup stable across long and short settings tabs', async ({ extensionContext, extensionUrl }, testInfo) => {
  const site = await extensionContext.newPage();
  await site.goto(extensionUrl);
  await add(site, 'geometry');
  await site.route('https://auri.test/', route => route.fulfill({ contentType: 'text/html', body: '<title>Fixture</title>' }));
  await site.goto('https://auri.test/');
  const popup = await openAction(extensionContext, site, extensionUrl);
  // Remove the fixture's tab viewport override only on the toolbar popup.
  const cdp = await extensionContext.newCDPSession(popup);
  await cdp.send('Emulation.clearDeviceMetricsOverride');
  await cdp.detach();
  await popup.getByRole('button', { name: '设置', exact: true }).click();
  const nav = popup.getByRole('navigation', { name: '设置分类' });
  const measure = () => nav.evaluate(async navigation => {
    await new Promise<number>(requestAnimationFrame);
    await new Promise<number>(requestAnimationFrame);
    const { width, height } = document.querySelector('.app-shell')!.getBoundingClientRect();
    const header = document.querySelector('header')!.getBoundingClientRect();
    const tabs = navigation.getBoundingClientRect();
    const content = document.querySelector('.settings-content')!;
    const contentBounds = content.getBoundingClientRect();
    return {
      viewport: { width: innerWidth, height: innerHeight },
      shell: { width, height },
      header: { x: header.x, width: header.width },
      nav: { x: tabs.x, width: tabs.width },
      content: { x: contentBounds.x, width: content.clientWidth },
      overflow: document.documentElement.scrollWidth > innerWidth || content.scrollWidth > content.clientWidth,
    };
  });

  const lastAction = popup.getByRole('button', { name: '删除此密钥', exact: true });
  await expect(lastAction).toBeVisible();
  const baseline = await measure();
  const samples = [{ section: '密钥管理', ...baseline }];
  await popup.getByText('匹配规则与网站图标', { exact: true }).click();
  await expect(lastAction).not.toBeInViewport();
  await lastAction.scrollIntoViewIfNeeded();
  await expect(lastAction).toBeInViewport({ ratio: 1 });
  await expect(nav).toBeInViewport({ ratio: 1 });
  samples.push({ section: '密钥管理（展开）', ...await measure() });
  for (const section of ['导入与备份', '偏好设置', '权限管理', '关于', '密钥管理']) {
    await nav.getByRole('button', { name: section, exact: true }).click();
    await expect(popup.getByRole('heading', { name: section, exact: true })).toBeInViewport();
    if (section === '权限管理') await expect(popup.getByText('identity 未授予', { exact: true })).toBeVisible();
    samples.push({ section, ...await measure() });
  }
  await writeFile(testInfo.outputPath('settings-geometry.json'), JSON.stringify(samples, null, 2));
  for (const sample of samples) {
    expect(sample.overflow, sample.section).toBe(false);
    expect(sample.viewport, sample.section).toEqual(baseline.viewport);
    for (const part of ['shell', 'header', 'nav', 'content'] as const) {
      expect(sample[part].width, `${sample.section} ${part}`).toBeCloseTo(baseline[part].width, 0);
    }
    expect(sample.shell.height, sample.section).toBeCloseTo(baseline.shell.height, 0);
    expect(sample.header.x, sample.section).toBeCloseTo(baseline.header.x, 0);
    expect(sample.nav.x, sample.section).toBeCloseTo(baseline.nav.x, 0);
    expect(sample.content.x, sample.section).toBeCloseTo(baseline.content.x, 0);
  }
});

test('keeps settings headings undecorated and controls keyboard-visible with themed scrollbars', async ({ extensionContext, extensionUrl }, testInfo) => {
  const page = await extensionContext.newPage();
  await page.setViewportSize({ width: 369, height: 600 });
  await page.goto(extensionUrl);
  await add(page, 'appearance');
  const scrollTop = () => page.locator('.settings-content').evaluate(content => content.scrollTop);
  await page.getByRole('button', { name: '设置', exact: true }).click();
  for (const theme of ['light', 'dark']) {
    await page.getByRole('button', { name: '偏好设置', exact: true }).click();
    await page.getByLabel('外观主题', { exact: true }).selectOption(theme);
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await page.getByRole('button', { name: '密钥管理', exact: true }).click();
    const heading = page.getByRole('heading', { name: '密钥管理', exact: true });
    await expect(heading).toBeFocused();
    await expect(heading).toHaveCSS('outline-style', 'none');
    await page.keyboard.press('Control+Home');
    await expect.poll(scrollTop).toBe(0);
    for (const width of [320, 377]) {
      await page.setViewportSize({ width, height: 600 });
      const bounds = await page.getByRole('navigation', { name: '设置分类', exact: true }).getByRole('button').evaluateAll(buttons => buttons.map(button => {
        const rect = button.getBoundingClientRect();
        return { top: rect.top, left: rect.left, right: rect.right };
      }));
      expect(new Set(bounds.map(rect => rect.top)).size).toBe(1);
      expect(bounds.every(rect => rect.left >= 0 && rect.right <= width)).toBe(true);
      const action = page.getByRole('button', { name: '添加密钥', exact: true });
      await expect(action).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      const titleBounds = (await heading.boundingBox())!;
      const actionBounds = (await action.boundingBox())!;
      expect(actionBounds.x).toBeGreaterThanOrEqual(titleBounds.x + titleBounds.width);
      expect(Math.abs(actionBounds.y + actionBounds.height / 2 - titleBounds.y - titleBounds.height / 2)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: testInfo.outputPath(`settings-${theme}-${width}.png`), fullPage: true });
    }
    await page.keyboard.press('Tab');
    const addButton = page.getByRole('button', { name: '添加密钥', exact: true });
    await expect(addButton).toBeFocused();
    await expect(addButton).toHaveCSS('outline-style', 'solid');
    await page.getByText('匹配规则与网站图标', { exact: true }).click();
    await addButton.focus();
    const previousScroll = await scrollTop();
    await page.mouse.move(300, 500);
    await page.mouse.wheel(0, 400);
    await expect.poll(scrollTop).toBeGreaterThan(previousScroll);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('keeps data tools in settings and persists preferences with actual permission management', async ({ extensionContext, extensionUrl }, testInfo) => {
  const page = await extensionContext.newPage();
  const errors: string[] = [];
  extensionContext.on('weberror', error => errors.push(error.error().message));
  await page.goto(extensionUrl);
  await add(page, 'settings');
  await expect(page.getByRole('searchbox')).toHaveCount(0);
  await expect(page.getByRole('link', { name: '恢复备份', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^导出 (JSON|TXT)$/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: '远程备份', exact: true })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('auri-home.png'), fullPage: true });
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await expect(page.getByRole('button', { name: '设置', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '返回密钥', exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: '导入与备份', exact: true }).click();
  await expect(page.getByRole('link', { name: '导入密钥', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: '恢复备份', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: '远程备份', exact: true })).toHaveAttribute('href', 'popup.html?remote=1');
  await expect(page.getByRole('button', { name: '导出 JSON', exact: true })).toBeEnabled();
  await expect(page.getByRole('button', { name: '导出 TXT', exact: true })).toHaveAccessibleDescription(/明文密钥.*不含网站规则/);
  await page.getByRole('button', { name: '偏好设置', exact: true }).click();
  await page.getByLabel('外观主题', { exact: true }).selectOption('dark');
  await page.getByLabel('紧凑排列', { exact: true }).check();
  await page.getByLabel('自动筛选当前网站', { exact: true }).uncheck();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.getByRole('button', { name: '返回密钥', exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: '偏好设置', exact: true }).click();
  await expect(page.getByLabel('外观主题', { exact: true })).toHaveValue('dark');
  await expect(page.getByLabel('紧凑排列', { exact: true })).toBeChecked();
  await expect(page.getByLabel('自动筛选当前网站', { exact: true })).not.toBeChecked();
  await page.setViewportSize({ width: 320, height: 660 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('auri-preferences-320.png'), fullPage: true });
  await page.getByRole('button', { name: '权限管理', exact: true }).click();
  await expect(page.locator('.settings-permissions')).toContainText('activeTab 已授予');
  await expect(page.locator('.settings-permissions')).toContainText('scripting 已授予');
  await expect(page.locator('.settings-permissions')).toContainText('clipboardWrite 已授予');
  await expect(page.getByText('identity 未授予', { exact: true })).toBeVisible();
  await expect(page.getByText('尚未授予 HTTPS 网站权限。', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /移除.*授权/ })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('auri-permissions.png'), fullPage: true });
  const opened = extensionContext.waitForEvent('page');
  await page.getByRole('button', { name: '浏览器权限设置', exact: true }).click();
  const manager = await opened;
  const managerScheme = process.env.AURI_BROWSER === 'edge' ? 'edge' : 'chrome';
  await expect(manager).toHaveURL(`${managerScheme}://extensions/?id=${new URL(extensionUrl).hostname}`);
  await manager.close();
  await page.getByRole('button', { name: '关于', exact: true }).click();
  const policyOpened = extensionContext.waitForEvent('page');
  await page.getByRole('link', { name: '隐私政策', exact: true }).click();
  const policy = await policyOpened;
  await expect(policy).toHaveURL(new URL('privacy.html', extensionUrl).href);
  await expect(policy.getByRole('heading', { level: 1, name: 'Auri 隐私政策', exact: true })).toBeVisible();
  await policy.screenshot({ path: testInfo.outputPath('auri-privacy.png'), fullPage: true });
  await policy.close();
  expect(errors).toEqual([]);
});

test('validates the complete edit and preserves untouched keys, codes and newer revisions', async ({ extensionContext, extensionUrl }) => {
  const page = await extensionContext.newPage();
  await page.clock.setFixedTime(new Date(60_000));
  await page.goto(extensionUrl);
  await add(page, 'other');
  await add(page, 'edit', '*.before.test');
  const code = page.getByRole('button', { name: '填充 Synthetic · edit 的验证码', exact: true });
  await expect(code).toHaveAccessibleDescription(/^验证码 \d{6}$/);
  const expected = await code.locator('.otp-code').innerText();
  await page.getByRole('button', { name: '设置', exact: true }).click();
  const issuer = page.getByLabel('密钥名称', { exact: true });
  const label = page.getByLabel('备注（可选）', { exact: true });
  const domains = page.getByLabel('网站域名', { exact: true });
  const save = page.getByRole('button', { name: '保存修改', exact: true });
  await issuer.fill('   ');
  await label.fill('changed');
  await save.click();
  await expect(page.getByRole('alert')).toContainText('请填写密钥名称');
  await issuer.fill('  Edited  ');
  await domains.fill('https://invalid.test');
  await save.click();
  await expect(page.getByRole('alert')).toContainText('域名规则无效');
  await page.reload();
  await expect(code).toBeVisible();
  const stale = await extensionContext.newPage();
  await stale.goto(`${extensionUrl}?settings=1`);
  await stale.getByLabel('选择密钥', { exact: true }).selectOption({ label: 'Synthetic · edit' });
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByLabel('选择密钥', { exact: true }).selectOption({ label: 'Synthetic · edit' });
  await expect(domains).toHaveValue('*.before.test');
  await issuer.fill('  Edited  ');
  await label.fill('   ');
  await domains.fill('*.AFTER.test,*.after.test');
  await save.click();
  await expect(page.getByText('修改已保存。', { exact: true })).toBeVisible();
  await expect(issuer).toHaveValue('Edited');
  await expect(label).toHaveValue('');
  await expect(domains).toHaveValue('*.after.test');
  await stale.getByLabel('密钥名称', { exact: true }).fill('Lost');
  await stale.getByRole('button', { name: '保存修改', exact: true }).click();
  await expect(stale.getByRole('alert')).toContainText('其他窗口');
  await page.reload();
  await expect(page.getByRole('button', { name: '填充 Edited 的验证码', exact: true })).toHaveAccessibleDescription(`验证码 ${expected}`);
  await expect(page.getByRole('button', { name: '填充 Synthetic · other 的验证码', exact: true })).toBeVisible();
});

test('saves multiple domains and filters the real action popup by exact and wildcard host boundaries', async ({ extensionContext, extensionUrl }, testInfo) => {
  const editor = await extensionContext.newPage();
  await editor.goto(extensionUrl);
  await expect(editor.getByRole('heading', { name: '还没有本地密钥', exact: true })).toBeVisible();
  await add(editor, 'exact', 'auri.test');
  await add(editor, 'wildcard', '*.auri.test');
  await add(editor, 'unrelated', 'elsewhere.test');
  await add(editor, 'unbound');
  await editor.getByRole('button', { name: '设置', exact: true }).click();
  await editor.getByLabel('选择密钥', { exact: true }).selectOption({ label: 'Synthetic · exact' });
  await editor.getByLabel('网站域名', { exact: true }).fill('https://auri.test/path');
  await editor.getByRole('button', { name: '保存修改', exact: true }).click();
  await expect(editor.getByRole('alert')).toContainText('域名规则无效');
  await editor.getByLabel('网站域名', { exact: true }).fill('auri.test\nlogin.auri.test\naccount.example.test');
  await editor.getByRole('button', { name: '保存修改', exact: true }).click();
  await expect(editor.getByText('修改已保存。', { exact: true })).toBeVisible();
  await editor.reload();
  await editor.getByRole('button', { name: '设置', exact: true }).click();
  await editor.getByLabel('选择密钥', { exact: true }).selectOption({ label: 'Synthetic · exact' });
  await expect(editor.getByLabel('网站域名', { exact: true })).toHaveValue('auri.test\nlogin.auri.test\naccount.example.test');
  await editor.close();
  await extensionContext.route('http://**/*', route => route.fulfill({ contentType: 'text/html', body: '<title>Synthetic website</title><p>Domain matching fixture</p>' }));
  const site = await extensionContext.newPage();
  await site.goto('http://login.auri.test/');
  let popup = await openAction(extensionContext, site, extensionUrl);
  await expect(popup.getByRole('listitem')).toHaveCount(2);
  await expect(popup.getByRole('button', { name: '填充 Synthetic · exact 的验证码', exact: true })).toBeVisible();
  await expect(popup.getByRole('button', { name: '填充 Synthetic · wildcard 的验证码', exact: true })).toBeVisible();
  await popup.screenshot({ path: testInfo.outputPath('auri-site-popup.png') });
  await popup.close();
  await site.goto('http://auri.test/');
  popup = await openAction(extensionContext, site, extensionUrl);
  await expect(popup.getByRole('listitem')).toHaveCount(1);
  await expect(popup.getByRole('button', { name: '填充 Synthetic · exact 的验证码', exact: true })).toBeVisible();
  await popup.close();
  await site.goto('http://auri.test.evil.test/');
  popup = await openAction(extensionContext, site, extensionUrl);
  await expect(popup.getByRole('listitem')).toHaveCount(4);
  await expect(popup.getByRole('button', { name: '填充 Synthetic · unrelated 的验证码', exact: true })).toBeVisible();
  await popup.screenshot({ path: testInfo.outputPath('auri-unmatched-all-keys.png'), fullPage: true });
  await popup.close();
  await site.goto('http://login.auri.test/');
  popup = await openAction(extensionContext, site, extensionUrl);
  await popup.getByRole('button', { name: '设置', exact: true }).click();
  await popup.getByRole('button', { name: '偏好设置', exact: true }).click();
  await popup.getByLabel('自动筛选当前网站', { exact: true }).uncheck();
  await popup.close();
  popup = await openAction(extensionContext, site, extensionUrl);
  await expect(popup.getByRole('listitem')).toHaveCount(4);
});

test('matches imported Aliyun keys automatically in the real action popup', async ({ extensionContext, extensionUrl }, testInfo) => {
  const errors: string[] = [];
  extensionContext.on('weberror', error => errors.push(error.error().message));
  const editor = await extensionContext.newPage();
  await editor.goto(`${extensionUrl}?import=1`);
  await editor.getByLabel('密钥文件', { exact: true }).setInputFiles({
    name: 'synthetic.txt', mimeType: 'text/plain', buffer: Buffer.from([
      'otpauth://totp/Aliyun:fixture?secret=JBSWY3DPEHPK3PXP&issuer=Aliyun',
      'otpauth://totp/Other:fixture?secret=MFRGGZDFMZTWQ2LK&issuer=Other',
    ].join('\n')),
  });
  await editor.getByRole('button', { name: '合并导入', exact: true }).click();
  await expect(editor.getByRole('listitem')).toHaveCount(2);
  await editor.close();
  await extensionContext.route('https://**/*', route => route.fulfill({
    contentType: 'text/html', body: '<title>Neutral fixture</title><p>Website fixture</p>',
  }));
  const site = await extensionContext.newPage();
  for (const host of ['aliyun.com', 'www.aliyun.com', 'signin.aliyun.com']) {
    await site.goto(`https://${host}/`);
    const popup = await openAction(extensionContext, site, extensionUrl);
    await expect(popup.getByRole('listitem')).toHaveCount(1);
    await expect(popup.getByRole('button', { name: '填充 Aliyun · fixture 的验证码', exact: true })).toBeVisible();
    const header = await popup.locator('header').boundingBox();
    const keys = await popup.getByRole('list', { name: '验证密钥' }).boundingBox();
    expect(header).not.toBeNull();
    expect(keys).not.toBeNull();
    expect(keys!.y - (header!.y + header!.height)).toBeLessThanOrEqual(16);
    const shell = await popup.locator('.app-shell').boundingBox();
    const footer = await popup.locator('footer').boundingBox();
    expect(shell).not.toBeNull();
    expect(footer).not.toBeNull();
    expect(shell!.y + shell!.height - (footer!.y + footer!.height)).toBeLessThanOrEqual(1);
    await popup.screenshot({ path: testInfo.outputPath(`auri-${host}.png`) });
    await popup.close();
  }
  await site.goto('https://aliyun.com.evil.test/');
  const popup = await openAction(extensionContext, site, extensionUrl);
  await expect(popup.getByRole('listitem')).toHaveCount(2);
  await expect(popup.getByRole('button', { name: '填充 Other · fixture 的验证码', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('fills a one-time-code input from the real action popup', async ({ extensionContext, extensionUrl }) => {
  const errors: string[] = [];
  extensionContext.on('weberror', error => errors.push(error.error().message));
  const editor = await extensionContext.newPage();
  await editor.goto(extensionUrl);
  await add(editor, 'autofill', 'fill.auri.test');
  await editor.close();
  await extensionContext.route('http://fill.auri.test/*', route => route.fulfill({
    contentType: 'text/html', body: '<form><label>验证码 <input autocomplete="one-time-code" inputmode="numeric" maxlength="6"></label></form>',
  }));
  const site = await extensionContext.newPage();
  await site.goto('http://fill.auri.test/login');
  const popup = await openAction(extensionContext, site, extensionUrl);
  const button = popup.getByRole('button', { name: '填充 Synthetic · autofill 的验证码', exact: true });
  await expect(button).toBeVisible();
  await expect(popup.locator('.otp-code')).toHaveText(/^\d{6}$/);
  await button.click();
  await expect(site.locator('input[autocomplete="one-time-code"]')).toHaveValue(/^\d{6}$/);
  await expect(site.locator('input[autocomplete="one-time-code"]')).toBeFocused();
  await expect(popup.locator('.status-message')).toHaveCount(0);
  expect(errors).toEqual([]);
});
test('aligns mixed code lengths at 320px and fills from the name side of each row', async ({ extensionContext, extensionUrl }) => {
  const editor = await extensionContext.newPage();
  await editor.setViewportSize({ width: 320, height: 600 });
  await editor.goto(extensionUrl);
  await add(editor, 'six', '*.auri.test');
  await editor.getByRole('button', { name: '设置', exact: true }).click();
  await editor.getByRole('button', { name: '添加密钥', exact: true }).click();
  await editor.getByLabel('密钥名称', { exact: true }).fill('A very long service name'.repeat(6));
  await editor.getByLabel('备注（可选）', { exact: true }).fill('辨认密钥'.repeat(40));
  await editor.getByLabel('设置密钥（Base32）', { exact: true }).fill('JBSWY3DPEHPK3PXP');
  await editor.getByLabel('匹配网站（可选）', { exact: true }).fill('*.auri.test');
  await editor.getByText('验证参数', { exact: true }).click();
  await editor.getByLabel('位数', { exact: true }).selectOption('8');
  await editor.getByRole('button', { name: '保存密钥', exact: true }).click();
  await expect(editor.getByText('密钥已保存。', { exact: true })).toBeVisible();
  await editor.getByRole('button', { name: '返回密钥', exact: true }).click();
  await expect(editor.locator('.otp-code').first()).toHaveText(/^\d{6}$/);
  await expect(editor.locator('.otp-code').last()).toHaveText(/^\d{8}$/);
  const edges = await editor.locator('.otp-code').evaluateAll(elements => elements.map(element => element.getBoundingClientRect().right));
  expect(edges[0]).toBeCloseTo(edges[1]!, 0);
  expect(await editor.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await editor.close();
  await extensionContext.route('http://rows.auri.test/*', route => route.fulfill({ contentType: 'text/html', body: '<input autocomplete="one-time-code" maxlength="8">' }));
  const site = await extensionContext.newPage();
  await site.goto('http://rows.auri.test/login');
  const popup = await openAction(extensionContext, site, extensionUrl);
  await popup.getByRole('listitem').last().click({ position: { x: 15, y: 25 } });
  await expect(site.locator('input')).toHaveValue(/^\d{8}$/);
});

test('fills a localized text OTP field without site-specific logic', async ({ extensionContext, extensionUrl }) => {
  const errors: string[] = [];
  extensionContext.on('weberror', error => errors.push(error.error().message));
  const editor = await extensionContext.newPage();
  await editor.goto(extensionUrl);
  await add(editor, 'tianyi', 'tianyi.auri.test');
  await editor.close();
  await extensionContext.route('http://tianyi.auri.test/*', route => route.fulfill({
    contentType: 'text/html; charset=utf-8', body: '<form><input type="text" placeholder="请输入6位动态验证码"></form>',
  }));
  const site = await extensionContext.newPage();
  await site.goto('http://tianyi.auri.test/login');
  const popup = await openAction(extensionContext, site, extensionUrl);
  await popup.getByRole('button', { name: '填充 Synthetic · tianyi 的验证码', exact: true }).click();
  await expect(site.locator('input[placeholder="请输入6位动态验证码"]')).toHaveValue(/^\d{6}$/);
  expect(errors).toEqual([]);
});
test('does not overwrite user content or guess between unmarked text fields', async ({ extensionContext }) => {
  const page = await extensionContext.newPage();
  for (const html of [
    '<input name="otp" value="user-entered-text">',
    '<input name="otp" value="user-entered-text"><input id="unrelated">',
    '<input type="password" autofocus>',
    '<input name="otp" type="hidden">',
    '<input name="otp" readonly>',
    '<input name="otp" disabled>',
    '<fieldset disabled><input name="otp"></fieldset>',
    '<input name="otp" onfocus="this.value=\'\'">',
    '<form><input name="extension" maxlength="1" value="7"><div><input autocomplete="one-time-code" maxlength="1"><input maxlength="1"><input maxlength="1"><input maxlength="1"><input maxlength="1"></div></form>',
    '<input id="left"><input id="right">',
    '<input name="otp" maxlength="4">',
    '<input name="otp" maxlength="4"><input id="unrelated">',
    '<input name="otp" maxlength="4"><input inputmode="numeric">',
    '<input name="otp" maxlength="4"><input id="unrelated" autofocus>',
  ]) {
    await page.setContent(html);
    const before = await page.locator('input').evaluateAll(elements => elements.map(element => (element as HTMLInputElement).value));
    expect(await page.evaluate(fillOtpInput, '001234')).toBe(false);
    expect(await page.locator('input').evaluateAll(elements => elements.map(element => (element as HTMLInputElement).value))).toEqual(before);
  }
});

test('prefers explicitly hinted segments over an unrelated focused field', async ({ extensionContext }) => {
  const page = await extensionContext.newPage();
  await page.setContent('<input id="account"><div>' + Array.from({ length: 6 }, (_, index) => `<input maxlength="1" ${index === 0 ? 'autocomplete="one-time-code"' : ''}>`).join('') + '</div>');
  await page.locator('#account').focus();
  expect(await page.evaluate(fillOtpInput, '001234')).toBe(true);
  await expect(page.locator('#account')).toHaveValue('');
  for (let index = 0; index < 6; index += 1) await expect(page.locator('div input').nth(index)).toHaveValue('001234'[index]!);
});

test('refills an unmarked text field after focus moves to a submit button', async ({ extensionContext }) => {
  const page = await extensionContext.newPage();
  await page.setContent('<input><button>登录</button>');
  expect(await page.evaluate(fillOtpInput, '001234')).toBe(true);
  await expect(page.locator('input')).toHaveValue('001234');
  await page.locator('button').focus();
  expect(await page.evaluate(fillOtpInput, '005678')).toBe(true);
  await expect(page.locator('input')).toHaveValue('005678');
});
test('recognizes an upstream totp hint among multiple text fields', async ({ extensionContext }) => {
  const page = await extensionContext.newPage();
  await page.setContent('<input id="other"><input name="totp">');
  expect(await page.evaluate(fillOtpInput, '001234')).toBe(true);
  await expect(page.locator('[name="totp"]')).toHaveValue('001234');
  await expect(page.locator('#other')).toHaveValue('');
});


test('does not report segmented fill success after focus clears a digit', async ({ extensionContext }) => {
  const page = await extensionContext.newPage();
  await page.setContent('<div>' + Array.from({ length: 6 }, (_, index) => `<input maxlength="1" ${index === 0 ? 'autocomplete="one-time-code"' : ''} ${index === 5 ? 'onfocus="this.value=\'\'"' : ''}>`).join('') + '</div>');
  expect(await page.evaluate(fillOtpInput, '001234')).toBe(false);
  await expect(page.locator('input').last()).toHaveValue('');
});

test('keeps leading zeroes and refills text-only segmented widgets', async ({ extensionContext }) => {
  const page = await extensionContext.newPage();
  await page.setContent('<div>' + Array.from({ length: 6 }, (_, index) => `<label><input maxlength="1" ${index === 0 ? 'autocomplete="one-time-code"' : ''}></label>`).join('') + '</div>');
  for (const code of ['001234', '005678']) {
    expect(await page.evaluate(fillOtpInput, code)).toBe(true);
    for (let index = 0; index < code.length; index += 1) await expect(page.locator('input').nth(index)).toHaveValue(code[index]!);
    await expect(page.locator('input').last()).toBeFocused();
  }
});

test('fills ordinary text fields without OTP metadata and preserves unrelated input', async ({ extensionContext, extensionUrl }, testInfo) => {
  const editor = await extensionContext.newPage();
  await editor.goto(extensionUrl);
  await add(editor, 'generic', 'generic.auri.test');
  await editor.close();
  const fixtures = [
    { html: '<input type="text">', target: 'input', focus: false },
    { html: '<input id="left"><input id="right">', target: '#right', focus: true },
    { html: '<input name="account" value="existing-user"><input type="password" value="keep-password"><input id="answer">', target: '#answer', focus: false },
    { html: '<input name="account" value="existing-user"><input id="answer" name="twoFactorCode">', target: '#answer', focus: false },
    { html: '<label for="answer">动态口令</label><input id="answer"><input name="phone" inputmode="numeric">', target: '#answer', focus: false },
  ];
  for (const [index, fixture] of fixtures.entries()) {
    await extensionContext.route(`http://generic.auri.test/${index}`, route => route.fulfill({
      contentType: 'text/html; charset=utf-8', body: `<form>${fixture.html}<output></output></form><script>document.querySelector('form').addEventListener('input', e => { document.querySelector('output').textContent = e.target.value; });</script>`,
    }));
    const site = await extensionContext.newPage();
    await site.goto(`http://generic.auri.test/${index}`);
    if (fixture.focus) await site.locator(fixture.target).focus();
    const popup = await openAction(extensionContext, site, extensionUrl);
    await popup.getByRole('button', { name: '填充 Synthetic · generic 的验证码', exact: true }).click();
    await expect(site.locator(fixture.target)).toHaveValue(/^\d{6}$/);
    await expect(site.locator('output')).toHaveText(await site.locator(fixture.target).inputValue());
    await expect(site.locator(fixture.target)).toBeFocused();
    if (index === 1) await expect(site.locator('#left')).toHaveValue('');
    if (await site.locator('[name="account"]').count()) await expect(site.locator('[name="account"]')).toHaveValue('existing-user');
    if (await site.locator('[type="password"]').count()) await expect(site.locator('[type="password"]')).toHaveValue('keep-password');
    if (index === 0) await site.screenshot({ path: testInfo.outputPath('generic-text-filled.png') });
    await popup.close();
    await site.close();
  }
});



test('fills segmented OTP inputs without touching unrelated numeric fields', async ({ extensionContext, extensionUrl }) => {
  const errors: string[] = [];
  extensionContext.on('weberror', error => errors.push(error.error().message));
  const editor = await extensionContext.newPage();
  await editor.goto(extensionUrl);
  await add(editor, 'segmented', 'segments.auri.test');
  await editor.close();
  await extensionContext.route('http://segments.auri.test/*', route => route.fulfill({
    contentType: 'text/html', body: '<form><input name="phone" inputmode="numeric" maxlength="11"><input name="extension" inputmode="numeric" maxlength="1"><div id="otp"><input autocomplete="one-time-code" inputmode="numeric" maxlength="1"><input inputmode="numeric" maxlength="1"><input inputmode="numeric" maxlength="1"><input inputmode="numeric" maxlength="1"><input inputmode="numeric" maxlength="1"><input inputmode="numeric" maxlength="1"></div></form>',
  }));
  const site = await extensionContext.newPage();
  await site.goto('http://segments.auri.test/login');
  const popup = await openAction(extensionContext, site, extensionUrl);
  await popup.getByRole('button', { name: '填充 Synthetic · segmented 的验证码', exact: true }).click();
  const boxes = site.locator('#otp input');
  const values = await boxes.evaluateAll(elements => elements.map(element => (element as HTMLInputElement).value));
  expect(values.join('')).toMatch(/^\d{6}$/);
  await expect(site.locator('input[name="phone"]')).toHaveValue('');
  await expect(site.locator('input[name="extension"]')).toHaveValue('');
  await expect(boxes.nth(5)).toBeFocused();
  expect(errors).toEqual([]);
});
test('prefers a strongly hinted full OTP field over unrelated segmented inputs', async ({ extensionContext, extensionUrl }) => {
  const editor = await extensionContext.newPage();
  await editor.goto(extensionUrl);
  await add(editor, 'full', 'full.auri.test');
  await editor.close();
  await extensionContext.route('http://full.auri.test/*', route => route.fulfill({
    contentType: 'text/html', body: '<form><input id="full" autocomplete="one-time-code" inputmode="numeric" maxlength="6"><div id="other"><input inputmode="numeric" maxlength="1"><input inputmode="numeric" maxlength="1"><input inputmode="numeric" maxlength="1"><input inputmode="numeric" maxlength="1"><input inputmode="numeric" maxlength="1"><input inputmode="numeric" maxlength="1"></div></form>',
  }));
  const site = await extensionContext.newPage();
  await site.goto('http://full.auri.test/login');
  const popup = await openAction(extensionContext, site, extensionUrl);
  await popup.getByRole('button', { name: '填充 Synthetic · full 的验证码', exact: true }).click();
  await expect(site.locator('#full')).toHaveValue(/^\d{6}$/);
  const otherValues = await site.locator('#other input').evaluateAll(elements => elements.map(element => (element as HTMLInputElement).value));
  expect(otherValues.join('')).toBe('');
  await expect(site.locator('#full')).toBeFocused();
});

test('uses one management entry and keeps local keys without a required account name', async ({ extensionContext, extensionUrl }, testInfo) => {
  const page = await extensionContext.newPage();
  await page.setViewportSize({ width: 377, height: 600 });
  await page.goto(extensionUrl);
  const settingsButton = page.getByRole('button', { name: '设置', exact: true });
  await expect(settingsButton).toHaveCount(1);
  async function expectHeaderLayout(inSettings: boolean) {
    const heading = page.getByRole('heading', { name: '设置', exact: true });
    await expect(heading).toHaveCount(inSettings ? 1 : 0);
    const settings = page.getByRole('region', { name: '设置', exact: true });
    await expect(settings).toHaveCount(inSettings ? 1 : 0);
    if (inSettings) {
      await expect(heading).toHaveAttribute('id', 'settings-heading');
      await expect(settings).toHaveAttribute('aria-labelledby', 'settings-heading');
    }
    for (const width of [320, 377, 514]) {
      await page.setViewportSize({ width, height: 600 });
      const header = (await page.locator('.brand-header').boundingBox())!;
      const logo = (await page.locator('.brand-mark').boundingBox())!;
      const button = (await page.locator('.brand-header button').boundingBox())!;
      expect(Math.abs(button.x + button.width - header.x - header.width)).toBeLessThanOrEqual(1);
      expect(Math.abs(button.y + button.height / 2 - header.y - header.height / 2)).toBeLessThanOrEqual(1);
      if (inSettings) {
        const title = (await heading.boundingBox())!;
        expect(Math.abs(title.x + title.width / 2 - header.x - header.width / 2)).toBeLessThanOrEqual(1);
        expect(Math.abs(title.y + title.height / 2 - header.y - header.height / 2)).toBeLessThanOrEqual(1);
        expect(logo.x + logo.width).toBeLessThanOrEqual(title.x);
        expect(title.x + title.width).toBeLessThanOrEqual(button.x);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
    await page.setViewportSize({ width: 377, height: 600 });
  }
  await expectHeaderLayout(false);
  await expect(page.getByRole('button', { name: '添加密钥', exact: true })).toHaveCount(0);
  await page.keyboard.press('Tab');
  await expect(settingsButton).toBeFocused();
  await expect(settingsButton).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');
  await expectHeaderLayout(true);
  await expect(page.getByRole('heading', { name: '密钥管理', exact: true })).toBeFocused();
  await expect(page.getByRole('region', { name: '设置', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '添加密钥', exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: '添加密钥', exact: true }).click();
  await expect(page.getByRole('button', { name: '添加密钥', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '返回设置', exact: true })).toHaveCount(1);
  await expect(page.getByRole('button', { name: '取消', exact: true })).toHaveCount(0);
  await expectHeaderLayout(true);
  await expect(page.getByLabel('备注（可选）', { exact: true })).not.toHaveAttribute('required');
  await page.getByRole('button', { name: '返回设置', exact: true }).click();
  await expect(page.getByRole('button', { name: '返回密钥', exact: true })).toBeFocused();
  await page.getByRole('button', { name: '返回密钥', exact: true }).click();
  await expect(settingsButton).toBeFocused();
  await expectHeaderLayout(false);
  await add(page, '');
  await add(page, 'keep-this-note');
  await expect(page.getByRole('listitem')).toHaveCount(2);
  await expect(page.getByRole('button')).toHaveCount(3); // Settings and each key's own fill action only.
  await expect(page.locator('body')).not.toContainText('账户');
  await page.screenshot({ path: testInfo.outputPath('auri-local-keys.png'), fullPage: true });
  await page.getByRole('button', { name: '设置', exact: true }).click();
  const deletion = page.getByRole('region', { name: '删除所选密钥', exact: true });
  const deleteButton = deletion.getByRole('button', { name: '删除此密钥', exact: true });
  await expect(deleteButton).toBeVisible();
  await expect(deletion).toContainText('Synthetic · keep-this-note');
  await expect(page.getByRole('button', { name: '保存修改', exact: true })).toHaveCount(1);
  await page.getByLabel('选择密钥', { exact: true }).selectOption({ label: 'Synthetic' });
  await expect(deletion).toContainText('「Synthetic」');
  await expect(deletion).not.toContainText('keep-this-note');
  await expect(deleteButton).toHaveAccessibleDescription(/仅从 Auri 移除「Synthetic」/);
  await page.getByRole('heading', { name: '密钥管理', exact: true }).focus();
  await page.screenshot({ path: testInfo.outputPath('auri-key-management.png'), fullPage: true });
  await deleteButton.click();
  await page.getByRole('dialog').getByRole('button', { name: '取消', exact: true }).click();
  await expect(page.getByLabel('选择密钥', { exact: true }).locator('option')).toHaveCount(2);
  await deleteButton.click();
  await page.getByRole('dialog').getByRole('button', { name: '确认', exact: true }).click();
  await expect(page.getByText('密钥已删除并保存。', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '返回密钥', exact: true }).click();
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await expect(page.getByRole('button', { name: '填充 Synthetic · keep-this-note 的验证码', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await expect(page.getByRole('button', { name: '填充 Synthetic · keep-this-note 的验证码', exact: true })).toBeVisible();
  for (const destination of ['settings', 'import', 'restore', 'remote']) {
    await page.goto(`${extensionUrl}?${destination}=1`);
    await expectHeaderLayout(true);
  }
});
