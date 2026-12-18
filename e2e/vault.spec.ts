import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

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

async function selectText(page: Page, text: string, action = '合并导入') {
  const chooser = page.waitForEvent('filechooser');
  await page.getByLabel('密钥文件', { exact: true }).click();
  await (await chooser).setFiles({ name: 'synthetic.txt', mimeType: 'text/plain', buffer: Buffer.from(text) });
  await page.getByRole('button', { name: action, exact: true }).click();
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
  await expect(page.getByLabel('密钥文件', { exact: true })).toBeVisible();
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
  await page.getByRole('button', { name: '导出 JSON', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: '确认', exact: true }).click();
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
  await restore.getByRole('button', { name: '验证备份并继续', exact: true }).click();
  await expect(restore.getByRole('dialog')).toContainText(/包含 1 个密钥[\s\S]*替换全部 2 个本地密钥/);
  await restore.getByRole('dialog').getByRole('button', { name: '取消', exact: true }).click();
  await expect(restore.getByText('已取消恢复，本地密钥未更改。', { exact: true })).toBeVisible();
  await page.goto(extensionUrl);
  await expect(page.getByRole('listitem')).toHaveCount(2);
  await restore.getByRole('button', { name: '验证备份并继续', exact: true }).click();
  await restore.getByRole('dialog').getByRole('button', { name: '确认', exact: true }).click();
  await expect(restore.getByRole('listitem')).toHaveCount(1);
  await expect(restore.getByRole('button', { name: '填充 Synthetic · first 的验证码', exact: true })).toBeVisible();
  await restore.reload();
  await expect(restore.getByRole('listitem')).toHaveCount(1);
  await expect(restore.locator('input[type=password]')).toHaveCount(0);
});

for (const format of ['JSON', 'TXT'] as const) {
  test(`downloads and merges ${format} with parameters intact and no duplicate overwrites`, async ({ extensionContext, extensionUrl }, testInfo) => {
    const page = await extensionContext.newPage();
    await page.goto(extensionUrl);
    await page.getByRole('button', { name: '设置', exact: true }).click();
    await page.getByRole('button', { name: '添加密钥', exact: true }).click();
    await page.getByLabel('密钥名称', { exact: true }).fill('Synthetic');
    await page.getByLabel('备注（可选）', { exact: true }).fill('演示 + 测试');
    await page.getByLabel('设置密钥（Base32）', { exact: true }).fill(secret);
    await page.getByLabel('匹配网站（可选）', { exact: true }).fill('*.example.test');
    await page.getByText('验证参数', { exact: true }).click();
    await page.getByLabel('算法', { exact: true }).selectOption('SHA-256');
    await page.getByLabel('位数', { exact: true }).selectOption('8');
    await page.getByLabel('周期（秒）', { exact: true }).fill('45');
    await page.getByRole('button', { name: '保存密钥', exact: true }).click();
    await expect(page.getByText('密钥已保存。', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '导入与备份', exact: true }).click();
    const exportButton = page.getByRole('button', { name: `导出 ${format}`, exact: true });
    const downloads: string[] = [];
    page.on('download', file => downloads.push(file.suggestedFilename()));
    await exportButton.click();
    await expect(page.getByRole('dialog')).toContainText(`导出 ${format}？文件含明文密钥`);
    await page.getByRole('dialog').getByRole('button', { name: '取消', exact: true }).click();
    await expect(page.getByText('已取消导出。', { exact: true })).toBeVisible();
    expect(downloads).toEqual([]);
    const downloaded = page.waitForEvent('download');
    await exportButton.click();
    await page.getByRole('dialog').getByRole('button', { name: '确认', exact: true }).click();
    const file = await downloaded;
    expect(file.suggestedFilename()).toMatch(new RegExp(`\\.${format.toLowerCase()}$`));
    const path = testInfo.outputPath(file.suggestedFilename());
    await file.saveAs(path);
    const text = await readFile(path, 'utf8');
    expect(downloads).toEqual([file.suggestedFilename()]);
    expect(text).toContain(secret);
    if (format === 'JSON') {
      expect(JSON.parse(text)).toMatchObject({ format: 'auri-backup', version: 2, accounts: [
        { issuer: 'Synthetic', label: '演示 + 测试', algorithm: 'SHA-256', digits: 8, period: 45, domains: ['*.example.test'] },
      ] });
    } else {
      expect(text).toMatch(/^otpauth:\/\/totp\//);
      expect(text).not.toContain('example.test');
      const params = new URL(text.trim()).searchParams;
      expect(params.get('algorithm')).toBe('SHA256');
      expect(params.get('period')).toBe('45');
      expect(params.get('digits')).toBe('8');
    }
    await page.getByRole('button', { name: '密钥管理', exact: true }).click();
    await page.getByRole('button', { name: '删除此密钥', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: '确认', exact: true }).click();
    await expect(page.getByText('密钥已删除并保存。', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '返回密钥', exact: true }).click();
    await add(page, 'local');
    const importFile = async () => {
      await page.goto(`${extensionUrl}?import=1`);
      await page.getByLabel('密钥文件', { exact: true }).setInputFiles(path);
      await page.getByRole('button', { name: '合并导入', exact: true }).click();
      await expect(page.getByRole('listitem')).toHaveCount(2);
    };
    await importFile();
    await expect(page.getByText(/新增 1 个密钥/)).toBeVisible();
    await expect(page.getByRole('button', { name: '填充 Synthetic · 演示 + 测试 的验证码', exact: true })).toHaveAccessibleDescription(/^验证码 \d{8}$/);
    await page.getByRole('button', { name: '设置', exact: true }).click();
    await page.getByLabel('选择密钥', { exact: true }).selectOption({ label: 'Synthetic · 演示 + 测试' });
    await expect(page.getByLabel('网站域名', { exact: true })).toHaveValue(format === 'JSON' ? '*.example.test' : '');
    await page.getByLabel('备注（可选）', { exact: true }).fill('renamed');
    await page.getByRole('button', { name: '保存修改', exact: true }).click();
    await expect(page.getByText('修改已保存。', { exact: true })).toBeVisible();
    await importFile();
    await expect(page.getByText(/新增 0 个密钥，跳过 1 个重复密钥/)).toBeVisible();
    await expect(page.getByRole('button', { name: '填充 Synthetic · renamed 的验证码', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '填充 Synthetic · local 的验证码', exact: true })).toBeVisible();
  });
}

test('rejects a malformed JSON merge before writing or replacing any key', async ({ extensionContext, extensionUrl }) => {
  const page = await extensionContext.newPage();
  await page.goto(extensionUrl);
  await add(page, 'keep');
  await page.goto(`${extensionUrl}?import=1`);
  await page.getByLabel('密钥文件', { exact: true }).setInputFiles({
    name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"auri-backup","version":2,"accounts":[{}]}'),
  });
  await page.getByRole('button', { name: '合并导入', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page.goto(extensionUrl);
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await expect(page.getByRole('button', { name: '填充 Synthetic · keep 的验证码', exact: true })).toBeVisible();
});

test('refuses stale full restoration after a second window saves new data', async ({ extensionContext, extensionUrl }) => {
  const first = await extensionContext.newPage();
  await first.goto(extensionUrl);
  await add(first, 'existing');
  const second = await extensionContext.newPage();
  await second.goto(`${extensionUrl}?restore=1`);
  await second.getByLabel('Auri 备份文件', { exact: true }).setInputFiles({
    name: 'empty.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"auri-backup","version":2,"accounts":[]}'),
  });
  await second.getByRole('button', { name: '验证备份并继续', exact: true }).click();
  await expect(second.getByRole('dialog')).toBeVisible();
  await add(first, 'newer');
  await second.getByRole('dialog').getByRole('button', { name: '确认', exact: true }).click();
  await expect(second.getByRole('alert')).toContainText('其他窗口');
  await second.goto(extensionUrl);
  await expect(second.getByRole('listitem')).toHaveCount(2);
  await expect(second.getByRole('button', { name: '填充 Synthetic · newer 的验证码', exact: true })).toBeVisible();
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
  await selectText(page, lines.join('\n'), '验证并继续');
  await page.getByRole('dialog').getByRole('button', { name: '取消', exact: true }).click();
  await expect(page.getByRole('button', { name: '验证并继续', exact: true })).toBeEnabled();
  await expect(page.getByRole('heading', { name: '发现旧版加密保险库', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '验证并继续', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: '确认', exact: true }).click();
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
