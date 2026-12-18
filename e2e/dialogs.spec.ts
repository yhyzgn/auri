import { test, expect, openAction } from './fixtures';
import type { Page } from '@playwright/test';

const name = 'Synthetic' + 'W'.repeat(191);
const source = {
  name: 'synthetic.txt', mimeType: 'text/plain',
  buffer: Buffer.from('otpauth://totp/' + name + '?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'),
};
const cancelName = /^(取消|Cancel)$/;
const confirmName = /^(确认|Confirm)$/;

async function expectFits(page: Page, title: string) {
  const dialog = page.getByRole('dialog', { name: title, exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog).toBeInViewport({ ratio: 1 });
  await expect(dialog.getByRole('button', { name: cancelName })).toBeFocused();
  for (const button of await dialog.getByRole('button').all()) await expect(button).toBeInViewport({ ratio: 1 });
  expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  const copy = dialog.locator('.confirmation-copy');
  if (await copy.evaluate(node => node.scrollHeight > node.clientHeight)) {
    await copy.focus();
    await page.keyboard.press('End');
    await expect.poll(() => copy.evaluate(node => node.scrollTop)).toBeGreaterThan(0);
    await expect.poll(() => copy.evaluate(node => node.lastElementChild!.getBoundingClientRect().bottom <= node.getBoundingClientRect().bottom + 1)).toBe(true);
  }
  return dialog;
}

for (const uiLocale of ['zh-CN', 'en-US']) {
  test.describe(uiLocale, () => {
    test.use({ uiLocale });
    for (const compact of [false, true]) {
      test('all confirmations fit ' + (compact ? 'a 320×260 window' : 'the real toolbar popup'), async ({ extensionContext, extensionUrl }, testInfo) => {
        const english = uiLocale === 'en-US';
        const seed = await extensionContext.newPage();
        await seed.goto(extensionUrl + '?import=1');
        await seed.getByLabel(english ? 'Key file' : '密钥文件', { exact: true }).setInputFiles(source);
        await seed.getByRole('button', { name: english ? 'Merge keys' : '合并导入', exact: true }).click();
        await expect(seed.getByRole('listitem')).toHaveCount(1);
        let page: Page;
        if (compact) {
          page = seed;
          await page.setViewportSize({ width: 320, height: 260 });
        } else {
          await seed.route('https://auri-dialogs.test/', route => route.fulfill({ contentType: 'text/html', body: '<title>Dialog test</title>' }));
          await seed.goto('https://auri-dialogs.test/');
          page = await openAction(extensionContext, seed, extensionUrl);
          const cdp = await extensionContext.newCDPSession(page);
          await cdp.send('Emulation.clearDeviceMetricsOverride');
          await cdp.detach();
        }
        const nativeDialogs: string[] = [];
        page.on('dialog', dialog => { nativeDialogs.push(dialog.message()); void dialog.dismiss(); });
        const downloads: string[] = [];
        page.on('download', download => downloads.push(download.suggestedFilename()));
        let backup: Buffer | undefined;
        await page.getByRole('button', { name: english ? 'Settings' : '设置', exact: true }).click();
        for (const theme of ['light', 'dark']) {
          await page.getByRole('button', { name: english ? 'Preferences' : '偏好设置', exact: true }).click();
          await page.locator('#settings-theme').selectOption(theme);
          await page.getByRole('button', { name: english ? 'Import & backup' : '导入与备份', exact: true }).click();
          for (const format of ['JSON', 'TXT']) {
            const button = page.getByRole('button', { name: (english ? 'Export ' : '导出 ') + format, exact: true });
            const count = downloads.length;
            await button.click();
            const dialog = await expectFits(page, english ? 'Export keys?' : '导出密钥？');
            await expect(dialog).toContainText(english ? 'plaintext keys' : '明文密钥');
            await page.keyboard.press('Escape');
            await expect(dialog).not.toBeVisible();
            await expect(button).toBeEnabled();
            await expect(button).toBeFocused();
            expect(downloads).toHaveLength(count);
            await button.click();
            await expectFits(page, english ? 'Export keys?' : '导出密钥？');
            const downloaded = page.waitForEvent('download');
            await dialog.getByRole('button', { name: confirmName }).click();
            const download = await downloaded;
            const file = testInfo.outputPath(download.suggestedFilename());
            await download.saveAs(file);
            const bytes = await import('node:fs/promises').then(fs => fs.readFile(file));
            if (format === 'JSON') {
              backup = bytes;
              expect(JSON.parse(bytes.toString()).accounts[0].issuer).toBe(name);
            } else expect(bytes.toString()).toContain('otpauth://totp/');
            await expect(button).toBeEnabled();
            expect(downloads).toHaveLength(count + 1);
          }
        }
        await page.getByRole('button', { name: english ? 'Keys' : '密钥管理', exact: true }).click();
        const remove = page.getByRole('button', { name: english ? 'Delete this key' : '删除此密钥', exact: true });
        await remove.click();
        const deletion = await expectFits(page, english ? 'Delete key?' : '删除密钥？');
        await expect(deletion).toContainText(name);
        await page.screenshot({ path: testInfo.outputPath('delete-dialog.png') });
        await deletion.getByRole('button', { name: cancelName }).click();
        await expect(page.locator('#selected-key option')).toHaveCount(1);
        await expect(remove).toBeFocused();
        await remove.click();
        await deletion.getByRole('button', { name: confirmName }).click();
        await expect(page.getByText(english ? 'Key deleted.' : '密钥已删除并保存。', { exact: true })).toBeVisible();

        await page.goto(extensionUrl + '?restore=1');
        await page.getByLabel(english ? 'Auri backup file' : 'Auri 备份文件', { exact: true }).setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: backup! });
        const restore = page.getByRole('button', { name: english ? 'Verify backup and continue' : '验证备份并继续', exact: true });
        await restore.click();
        const restoration = await expectFits(page, english ? 'Restore backup?' : '恢复备份？');
        await expect(restoration).toContainText(english ? 'If browser sync is on' : '开启浏览器同步时');
        await page.screenshot({ path: testInfo.outputPath('restore-dialog.png') });
        await restoration.getByRole('button', { name: cancelName }).click();
        await expect(page.getByText(english ? 'Restore canceled. Local keys unchanged.' : '已取消恢复，本地密钥未更改。', { exact: true })).toBeVisible();
        await restore.click();
        await restoration.getByRole('button', { name: confirmName }).click();
        await expect(page.getByRole('listitem')).toHaveCount(1);

        // Isolated synthetic legacy data exercises the longer replacement warnings.
        await page.evaluate(async () => {
          const request = indexedDB.open('auri', 1);
          await new Promise<void>((resolve, reject) => {
            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
              const db = request.result;
              const tx = db.transaction('vault', 'readwrite');
              tx.objectStore('vault').put({ revision: 'legacy-dialog-test', envelope: {
                format: 'auri-vault', version: 1,
                kdf: { name: 'PBKDF2-SHA256', iterations: 600000, salt: 'synthetic' },
                cipher: { name: 'AES-GCM', iv: 'synthetic', data: 'original-ciphertext' },
              } }, 'primary');
              tx.oncomplete = () => { db.close(); resolve(); };
              tx.onabort = () => { db.close(); reject(tx.error); };
            };
          });
        });
        await page.goto(extensionUrl + '?restore=1');
        await page.getByLabel(english ? 'Auri backup file' : 'Auri 备份文件', { exact: true }).setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: backup! });
        await restore.click();
        const legacyRestore = await expectFits(page, english ? 'Restore backup?' : '恢复备份？');
        await expect(legacyRestore).toContainText(english ? 'legacy encrypted vault' : '旧版加密保险库');
        await legacyRestore.getByRole('button', { name: cancelName }).click();
        await page.goto(extensionUrl + '?import=1');
        await page.getByLabel(english ? 'Key file' : '密钥文件', { exact: true }).setInputFiles(source);
        const merge = page.getByRole('button', { name: english ? 'Verify and continue' : '验证并继续', exact: true });
        await merge.click();
        const replacement = await expectFits(page, english ? 'Replace legacy keys?' : '替换旧版密钥？');
        await expect(replacement).toContainText(english ? 'without decrypting or merging' : '不会解密或合并旧密钥');
        await replacement.getByRole('button', { name: cancelName }).click();
        await expect(merge).toBeEnabled();
        await merge.click();
        await replacement.getByRole('button', { name: confirmName }).click();
        await expect(page.getByRole('listitem')).toHaveCount(1);
        await page.evaluate(async () => {
          const request = indexedDB.open('auri', 1);
          await new Promise<void>((resolve, reject) => {
            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
              const db = request.result;
              const tx = db.transaction('vault', 'readwrite');
              tx.objectStore('vault').put({}, 'primary');
              tx.oncomplete = () => { db.close(); resolve(); };
              tx.onabort = () => { db.close(); reject(tx.error); };
            };
          });
        });
        await page.goto(extensionUrl + '?restore=1');
        await page.getByLabel(english ? 'Auri backup file' : 'Auri 备份文件', { exact: true }).setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: backup! });
        await restore.click();
        const recovery = await expectFits(page, english ? 'Restore backup?' : '恢复备份？');
        await expect(recovery).toContainText(english ? 'damaged local vault' : '损坏的本地保险库');
        await recovery.getByRole('button', { name: cancelName }).click();
        await restore.click();
        await recovery.getByRole('button', { name: confirmName }).click();
        await expect(page.getByRole('listitem')).toHaveCount(1);
        expect(nativeDialogs).toEqual([]);
        await page.close();
      });
    }
  });
}
