import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';

const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
const lines = [
  'otpauth://totp/ImportOne:first?issuer=ImportOne&secret=JBSWY3DPEHPK3PXP',
  'otpauth://totp/ImportTwo:second?issuer=ImportTwo&secret=MFRGGZDFMZTWQ2LK',
];

async function add(page: Page, label: string, expectSaved = true) {
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByRole('button', { name: '添加密钥', exact: true }).click();
  await page.getByLabel('密钥名称', { exact: true }).fill('Synthetic');
  await page.getByLabel('备注（可选）', { exact: true }).fill(label);
  await page.getByLabel('设置密钥（Base32）', { exact: true }).fill(secret);
  await page.getByRole('button', { name: '保存密钥', exact: true }).click();
  if (expectSaved) {
    await expect(page.getByText('密钥已保存。', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '返回密钥', exact: true }).click();
  }
}

async function selectText(page: Page, text: string) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByLabel('密钥文本文件', { exact: true }).click();
  await (await chooser).setFiles({ name: 'synthetic.txt', mimeType: 'text/plain', buffer: Buffer.from(text) });
  await page.getByRole('button', { name: '导入', exact: true }).click();
}

test('opens without password and imports through a stable tab and file chooser', async ({ extensionContext, extensionUrl }, testInfo) => {
  const popup = await extensionContext.newPage();
  const errors: string[] = [];
  extensionContext.on('weberror', error => errors.push(error.error().message));
  await popup.goto(extensionUrl);
  await expect(popup.getByRole('button', { name: '设置', exact: true })).toBeVisible();
  await expect(popup.locator('input[type=password]')).toHaveCount(0);
  await add(popup, 'existing');
  await expect(popup.getByRole('button', { name: '填充 Synthetic · existing 的验证码', exact: true })).toBeVisible();
  await popup.getByRole('button', { name: '设置', exact: true }).click();
  await popup.getByRole('button', { name: '导入与备份', exact: true }).click();
  const opened = extensionContext.waitForEvent('page');
  await popup.getByRole('link', { name: '导入密钥', exact: true }).click();
  const page = await opened;
  await expect(page.getByLabel('密钥文本文件', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: '导入密钥', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '返回设置', exact: true })).toHaveCount(1);
  await page.screenshot({ path: testInfo.outputPath('auri-passwordless-import.png'), fullPage: true });
  await popup.close();
  await selectText(page, lines.join('\r\n'));
  await expect(page.getByText(/新增 2 个密钥/)).toBeVisible();
  await expect(page).toHaveURL(extensionUrl);
  await expect(page.getByRole('listitem')).toHaveCount(3);
  await page.goto(`${extensionUrl}?import=1`);
  await selectText(page, lines.join('\n'));
  await expect(page.getByText(/跳过 2 个重复密钥/)).toBeVisible();
  await page.goto(`${extensionUrl}?import=1`);
  await selectText(page, 'otpauth://totp/Partial:never?issuer=Partial&secret=ONSWG4TFOQ\ninvalid');
  await expect(page.getByRole('alert')).toContainText('第 2 行');
  await page.goto(extensionUrl);
  await expect(page.getByRole('listitem')).toHaveCount(3);
  const fill = page.getByRole('button', { name: '填充 ImportOne · first 的验证码', exact: true });
  await expect(fill).toBeVisible();
  await expect(fill).toHaveAccessibleDescription(/^验证码 \d{6}$/);
  await expect(page.locator('.status-message')).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('auri-passwordless-accounts.png'), fullPage: true });
  expect(errors).toEqual([]);
});

test('exports plaintext backup and restores without a password or merging', async ({ extensionContext, extensionUrl }) => {
  const page = await extensionContext.newPage();
  await page.goto(extensionUrl);
  await add(page, 'first');
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByRole('button', { name: '导入与备份', exact: true }).click();
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出备份', exact: true }).click();
  const path = await (await downloaded).path();
  await page.getByRole('button', { name: '返回密钥', exact: true }).click();
  await add(page, 'second');
  await expect(page.getByRole('listitem')).toHaveCount(2);
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByRole('button', { name: '导入与备份', exact: true }).click();
  const opened = extensionContext.waitForEvent('page');
  await page.getByRole('link', { name: '恢复备份', exact: true }).click();
  const restore = await opened;
  await restore.getByLabel('Auri 备份文件', { exact: true }).setInputFiles(path!);
  restore.once('dialog', dialog => dialog.accept());
  await restore.getByRole('button', { name: '验证备份并继续', exact: true }).click();
  await expect(restore.getByRole('listitem')).toHaveCount(1);
  await expect(restore.getByRole('button', { name: '填充 Synthetic · first 的验证码', exact: true })).toBeVisible();
  await restore.reload();
  await expect(restore.getByRole('listitem')).toHaveCount(1);
  await expect(restore.locator('input[type=password]')).toHaveCount(0);
});

test('rejects stale writes without overwriting another tab', async ({ extensionContext, extensionUrl }) => {
  const first = await extensionContext.newPage();
  const second = await extensionContext.newPage();
  await first.goto(extensionUrl);
  await second.goto(extensionUrl);
  await expect(second.getByRole('button', { name: '设置', exact: true })).toBeVisible();
  await add(first, 'winner');
  await expect(first.getByRole('listitem')).toHaveCount(1);
  await add(second, 'stale', false);
  await expect(second.getByRole('alert')).toContainText('其他窗口');
  await second.reload();
  await expect(second.getByRole('button', { name: '填充 Synthetic · winner 的验证码', exact: true })).toBeVisible();
  await expect(second.getByRole('button', { name: '填充 Synthetic · stale 的验证码', exact: true })).toHaveCount(0);
});

test('preserves old encrypted records until a confirmed passwordless import', async ({ extensionContext, extensionUrl }) => {
  const page = await extensionContext.newPage();
  await page.goto(extensionUrl);
  await expect(page.getByRole('button', { name: '设置', exact: true })).toBeVisible();
  await page.evaluate(async () => {
    const opened = Promise.withResolvers<IDBDatabase>();
    const request = indexedDB.open('auri', 1);
    request.onsuccess = () => opened.resolve(request.result);
    request.onerror = () => opened.reject(request.error);
    const database = await opened.promise;
    const transaction = database.transaction('vault', 'readwrite');
    const completed = Promise.withResolvers<void>();
    transaction.oncomplete = () => { database.close(); completed.resolve(); };
    transaction.onabort = () => { database.close(); completed.reject(transaction.error); };
    transaction.objectStore('vault').put({ revision: 'legacy-synthetic', envelope: {
      format: 'auri-vault', version: 1,
      kdf: { name: 'PBKDF2-SHA256', iterations: 600000, salt: 'synthetic' },
      cipher: { name: 'AES-GCM', iv: 'synthetic', data: 'original-ciphertext' },
    } }, 'primary');
    await completed.promise;
  });
  await page.goto(`${extensionUrl}?import=1`);
  await expect(page.getByRole('heading', { name: '发现旧版加密保险库', exact: true })).toBeVisible();
  const cancelled = page.waitForEvent('dialog').then(dialog => dialog.dismiss());
  await selectText(page, lines.join('\n'));
  await cancelled;
  await expect(page.getByRole('button', { name: '导入', exact: true })).toBeEnabled();
  await expect(page.getByRole('heading', { name: '发现旧版加密保险库', exact: true })).toBeVisible();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: '导入', exact: true }).click();
  await expect(page.getByRole('listitem')).toHaveCount(2);
  const archived = await page.evaluate(async () => {
    const opened = Promise.withResolvers<IDBDatabase>();
    const request = indexedDB.open('auri', 1);
    request.onsuccess = () => opened.resolve(request.result);
    request.onerror = () => opened.reject(request.error);
    const database = await opened.promise;
    const transaction = database.transaction('vault', 'readonly');
    const record = transaction.objectStore('vault').get('legacy-backup:legacy-synthetic');
    const completed = Promise.withResolvers<string>();
    transaction.oncomplete = () => { database.close(); completed.resolve(record.result?.envelope?.cipher?.data); };
    transaction.onabort = () => { database.close(); completed.reject(transaction.error); };
    return completed.promise;
  });
  expect(archived).toBe('original-ciphertext');
});
