import { t } from './i18n';
import { BackupError, base64, decryptBackup, encryptBackup, validatePassphrase } from './remote-crypto';
import { authorizeDrive, driveFile, type DriveIdentity } from './remote-drive';
import { gitFile } from './remote-git';
import { fileClient, readText, strongEtag, type RemoteFetch, type RemoteFile, type RequestFile } from './remote-http';
import { targetOrigin, validateTarget, type RemoteTarget } from './remote-target';
import type { Account } from './types';

export interface RemoteAccess extends DriveIdentity {
  request: (permissions: { origins: string[]; permissions?: ['identity'] }) => Promise<boolean>;
  currentRevision: () => Promise<string | null>;
  fetch: RemoteFetch;
}

export type RemoteTransfer = {
  target: RemoteTarget;
  passphrase: string;
  credential?: string;
  username?: string;
} & ({ action: 'backup'; accounts: Account[]; revision: string | null; confirmation: string } | { action: 'restore' });

async function webdavFile(request: RequestFile, url: string): Promise<RemoteFile> {
  const response = await request(url, { allowMissing: true });
  const missing = response.status === 404;
  const etag = strongEtag(response);
  const content = missing ? null : await readText(response);
  return { content, async write(text) {
    if (!missing && !etag) throw new BackupError(t('服务器未返回强 ETag，无法安全更新。请改用新的文件地址。', 'The server did not return a strong ETag. To update safely, use a new file URL.'));
    const result = await request(url, {
      method: 'PUT', body: text, headers: { 'Content-Type': 'application/json',
        ...(missing ? { 'If-None-Match': '*' } : { 'If-Match': etag! }) },
    });
    void result.body?.cancel();
    // Some DAV gateways send an HTTP 200 login page even when they did not store the PUT.
    if (result.status === 200 || result.headers.get('content-type')?.includes('text/html')) {
      if (await readText(await request(url)) !== text) throw new BackupError(t('无法确认 WebDAV 写入结果，请检查文件地址和登录凭据。', 'Could not verify the WebDAV write. Check the file URL and login credentials.'));
    }
  } };
}

async function openFile(input: RemoteTransfer, access: RemoteAccess, signal: AbortSignal) {
  const target = validateTarget(input.target);
  const { username, credential } = input;
  if (target.provider === 'webdav') {
    if (!username?.trim() || /[:\p{C}]/u.test(username) || !credential) throw new BackupError(t('请填写 WebDAV 用户名和应用密码。', 'Enter your WebDAV username and app password.'));
  } else if (target.provider !== 'drive' && (!credential || !/^[!-~]+$/.test(credential))) {
    throw new BackupError(t('请填写有效的仓库访问令牌。', 'Enter a valid repository access token.'));
  }

  // Match patterns grant a hostname across ports. Fetch only the configured HTTPS endpoint.
  const origins = [`https://${new URL(targetOrigin(target)).hostname}/*`];
  const denied = t('未获浏览器授权。请允许访问此备份位置后重试。', 'The browser denied access. Allow access to this backup location and try again.');
  let granted: boolean;
  try {
    granted = await access.request(target.provider === 'drive' ? { origins, permissions: ['identity'] } : { origins });
  } catch {
    throw new BackupError(denied);
  }
  if (!granted) throw new BackupError(denied);
  signal.throwIfAborted();
  // Recheck after any OAuth, remote version checks and encryption, immediately before the write.
  const send: RemoteFetch = async (url, init) => {
    if (init.method !== 'GET') {
      if (input.action !== 'backup' || !input.revision || await access.currentRevision() !== input.revision) {
        throw new BackupError(t('本地密钥已在其他窗口更改，请重新打开远程备份页后再备份。', 'Your local keys changed in another window. Reopen Remote backup before backing up.'));
      }
      signal.throwIfAborted();
    }
    return access.fetch(url, init);
  };
  if (target.provider === 'drive') {
    const token = await authorizeDrive(target.clientId, access);
    return driveFile(fileClient(send, signal, { Authorization: `Bearer ${token}` }));
  }
  if (target.provider === 'webdav') {
    const basic = base64(new TextEncoder().encode(`${username}:${credential}`));
    return webdavFile(fileClient(send, signal, { Authorization: `Basic ${basic}` }), target.url);
  }
  const request = fileClient(send, signal, target.provider === 'github' ?
    { Authorization: `Bearer ${credential}` } : { 'PRIVATE-TOKEN': credential! });
  return gitFile(request, target);
}

export async function transferBackup(input: RemoteTransfer, access: RemoteAccess, signal: AbortSignal) {
  signal.throwIfAborted();
  validatePassphrase(input.passphrase);
  if (input.action === 'backup') {
    if (!input.accounts.length) throw new BackupError(t('还没有可备份的密钥。', 'There are no keys to back up.'));
    if (input.passphrase !== input.confirmation) throw new BackupError(t('两次输入的备份口令不一致，请重新确认。', 'The backup passphrases do not match. Confirm your passphrase again.'));
  }
  // Keep permission request in the click call stack. Verify any existing file before replacing it.
  const file = await openFile(input, access, signal);
  signal.throwIfAborted();
  const accounts = file.content === null ? null : await decryptBackup(file.content, input.passphrase);
  signal.throwIfAborted();
  if (input.action === 'restore') {
    if (!accounts) throw new BackupError(t('未找到远端备份，请检查位置和访问权限。', 'No remote backup found. Check the location and access permissions.'));
    return accounts;
  }
  const encrypted = await encryptBackup(input.accounts, input.passphrase);
  signal.throwIfAborted();
  await file.write(encrypted);
  signal.throwIfAborted();
  return null;
}
