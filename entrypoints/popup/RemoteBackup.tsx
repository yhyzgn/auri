import { useLayoutEffect, useRef, useState } from 'react';
import { browser } from 'wxt/browser';
import { t } from '../../lib/i18n';
import { transferBackup, type RemoteAccess } from '../../lib/remote-backup';
import { BackupError } from '../../lib/remote-crypto';
import { driveRedirect } from '../../lib/remote-drive';
import { rememberedTarget, rememberTarget, validateTarget, type RemoteTarget } from '../../lib/remote-target';
import { readVault } from '../../lib/storage';
import type { Account } from '../../lib/types';
import './remote-backup.css';

type RemoteBackupProps = {
  accounts: Account[];
  revision: string | null;
  busy: boolean;
  canBackup: boolean;
  onRestore: (accounts: Account[]) => Promise<boolean>;
};

const access: RemoteAccess = {
  extensionId: browser.runtime.id,
  request: permissions => browser.permissions.request(permissions),
  currentRevision: async () => (await readVault())?.revision ?? null,
  getRedirectURL: () => browser.identity.getRedirectURL(),
  launchWebAuthFlow: url => browser.identity.launchWebAuthFlow({ url, interactive: true }),
  fetch: (url, init) => fetch(url, init),
};

const locations = [['drive', 'Google Drive'], ['webdav', 'WebDAV'], ['github', t('Git 仓库', 'Git repository')]] as const;

function initialTarget(provider: RemoteTarget['provider']): RemoteTarget {
  if (provider === 'drive') return { provider, clientId: '' };
  if (provider === 'webdav') return { provider, url: '' };
  return { provider, repository: '', branch: 'main', path: 'auri-backup.json' };
}

function destination(target: RemoteTarget) {
  if (target.provider === 'drive') return `Google Drive · appDataFolder/auri-backup.json · ${target.clientId}`;
  if (target.provider === 'webdav') return target.url;
  return `${target.repository} · ${target.branch} · ${target.path}`;
}

export function RemoteBackup({ accounts, revision, busy, canBackup, onRestore }: RemoteBackupProps) {
  const [saved, setSaved] = useState<RemoteTarget | null>(null);
  const [loading, setLoading] = useState(true);
  const [unreadable, setUnreadable] = useState(false);
  const [remember, setRemember] = useState(false);
  const [target, setTarget] = useState<RemoteTarget>(() => initialTarget('drive'));
  const [running, setRunning] = useState<'backup' | 'restore' | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const active = useRef<AbortController | null>(null);
  const username = useRef<HTMLInputElement>(null);
  const credential = useRef<HTMLInputElement>(null);
  const passphrase = useRef<HTMLInputElement>(null);
  const confirmation = useRef<HTMLInputElement>(null);
  const provider = target.provider;
  const location = provider === 'gitlab' ? 'github' : provider;

  function clearSecrets() {
    for (const field of [username, credential, passphrase, confirmation]) {
      if (field.current) field.current.value = '';
    }
  }

  useLayoutEffect(() => {
    let closed = false;
    void rememberedTarget().then(value => {
      if (closed || !value) return;
      setSaved(value);
      setRemember(true);
      setTarget(value);
    }, () => {
      if (closed) return;
      setUnreadable(true);
      setError(t('无法读取已记住的位置。请清除后重新填写，远端文件不受影响。', 'Could not read the saved location. Clear it and enter it again. This will not affect the remote file.'));
    }).finally(() => { if (!closed) setLoading(false); });
    function cancel() {
      closed = true;
      active.current?.abort();
      active.current = null;
      clearSecrets();
    }
    window.addEventListener('pagehide', cancel);
    return () => {
      window.removeEventListener('pagehide', cancel);
      cancel();
    };
  }, []);

  function changeTarget(next: RemoteTarget) {
    clearSecrets();
    setTarget(next);
    setNotice('');
    setError('');
  }

  async function forget(reset: boolean) {
    setLoading(true);
    const cleared = await rememberTarget(null);
    setLoading(false);
    if (!cleared) {
      setError(t('浏览器未能清除位置，请检查本地存储权限。', 'The browser could not clear the location. Check local storage permissions.'));
      return;
    }
    setRemember(false);
    setSaved(null);
    setUnreadable(false);
    if (reset) changeTarget(initialTarget(provider));
  }

  async function transfer(action: 'backup' | 'restore') {
    if (busy || active.current || (action === 'backup' && !canBackup)) return;
    const operation = new AbortController();
    active.current = operation;
    setRunning(action);
    setError('');
    setNotice('');
    try {
      const location = validateTarget(target);
      const result = await transferBackup({ target: location,
        username: username.current?.value, credential: credential.current?.value, passphrase: passphrase.current!.value,
        ...(action === 'backup' ? { action, accounts, revision, confirmation: confirmation.current!.value } : { action }),
      }, access, operation.signal);
      operation.signal.throwIfAborted();
      clearSecrets();
      if (result && !await onRestore(result)) return;
      const savedLocation = remember && await rememberTarget(location);
      if (operation.signal.aborted) return;
      if (savedLocation) setSaved(location);
      if (!result) {
        const success = t(`已加密备份 ${accounts.length} 个密钥。`,
          `Encrypted and backed up ${accounts.length} ${accounts.length === 1 ? 'key' : 'keys'}.`);
        setNotice(remember && !savedLocation
          ? success + t('浏览器未能记住备份位置。', ' The browser could not save the backup location.')
          : success);
      }
    } catch (cause) {
      if (!operation.signal.aborted) {
        setError(cause instanceof BackupError ? cause.message : t('未能确认操作结果，请检查网络、备份位置和访问权限。', 'Could not verify the result. Check your network, backup location, and access permissions.'));
      }
    } finally {
      if (active.current === operation) {
        active.current = null;
        setRunning(null);
      }
    }
  }

  return (
    <div className="remote-backup">
      <fieldset disabled={busy || loading || running !== null}>
        <legend>{t('备份位置', 'Backup location')}</legend>
        <div className="remote-locations">
          {locations.map(([key, label]) => (
            <label key={key}>
              <input type="radio" name="location" checked={location === key} onChange={() => changeTarget(initialTarget(key))} />
              <span>{label}</span>
            </label>
          ))}
        </div>
        {target.provider === 'drive' ? (
          <>
            <label htmlFor="remote-client">{t('Google OAuth 客户端 ID', 'Google OAuth client ID')}</label>
            <input id="remote-client" autoComplete="off" spellCheck={false} placeholder="…apps.googleusercontent.com" value={target.clientId}
              onChange={event => changeTarget({ ...target, clientId: event.target.value })} />
            <p className="hint">{t('仅访问 Google Drive 隐藏的应用数据。恢复时须使用同一 Google 账号和 OAuth 项目。', 'Auri only accesses hidden app data in Google Drive. To restore, use the same Google account and OAuth project.')}</p>
            <details>
              <summary>{t('如何配置 Google Drive？', 'How do I set up Google Drive?')}</summary>
              {t('在 Google Cloud 启用 Drive API，配置授权同意屏幕并创建 Web 应用客户端。如处于测试阶段，请添加测试用户。将以下地址列为已获授权的重定向 URI，保留末尾斜杠。', 'In Google Cloud, enable the Drive API, configure the OAuth consent screen, and create a web application client. If the app is in testing, add test users. Add the following URL to the authorized redirect URIs, including the trailing slash.')}
              <code>{driveRedirect(access.extensionId)}</code>
              <p className="hint">{t('只填写公开客户端 ID，无需客户端密钥。操作时会请求浏览器身份验证权限，并打开 Google 授权窗口。文件保存在 appDataFolder/auri-backup.json。', 'Enter only the public client ID. No client secret is needed. When you back up or restore, Auri requests browser identity permission and opens a Google authorization window. The file is stored at appDataFolder/auri-backup.json.')}</p>
            </details>
          </>
        ) : target.provider === 'webdav' ? (
          <>
            <label htmlFor="remote-url">{t('WebDAV 文件地址', 'WebDAV file URL')}</label>
            <input id="remote-url" type="url" autoComplete="off" spellCheck={false} placeholder="https://dav.example.com/auri-backup.json"
              value={target.url} onChange={event => changeTarget({ ...target, url: event.target.value })} />
            <p className="hint">{t('请填写已有目录下的完整 HTTPS 文件地址。更新需服务器支持强 ETag 和条件写入。', 'Enter the full HTTPS URL of a file in an existing folder. Updates require a server that supports strong ETags and conditional writes.')}</p>
            <label htmlFor="remote-username">{t('WebDAV 用户名', 'WebDAV username')}</label>
            <input id="remote-username" autoComplete="off" spellCheck={false} ref={username}
              onChange={() => { if (credential.current) credential.current.value = ''; }} />
            <label htmlFor="remote-password">{t('WebDAV 应用密码', 'WebDAV app password')}</label>
            <input id="remote-password" type="password" autoComplete="off" ref={credential} />
          </>
        ) : (
          <>
            <label htmlFor="remote-platform">{t('托管平台', 'Hosting service')}</label>
            <select id="remote-platform" value={target.provider}
              onChange={event => changeTarget(initialTarget(event.target.value === 'github' ? 'github' : 'gitlab'))}>
              <option value="github">GitHub</option><option value="gitlab">GitLab</option>
            </select>
            <label htmlFor="remote-repository">{t('仓库地址', 'Repository URL')}</label>
            <input id="remote-repository" type="url" spellCheck={false} autoComplete="off" value={target.repository}
              placeholder={`https://${target.provider}.com/owner/repo`}
              onChange={event => changeTarget({ ...target, repository: event.target.value })} />
            <div className="remote-pair">
              <div>
                <label htmlFor="remote-branch">{t('已有分支', 'Existing branch')}</label>
                <input id="remote-branch" autoComplete="off" spellCheck={false} value={target.branch}
                  onChange={event => changeTarget({ ...target, branch: event.target.value })} />
              </div>
              <div>
                <label htmlFor="remote-path">{t('仓库内文件路径', 'File path in repository')}</label>
                <input id="remote-path" autoComplete="off" spellCheck={false} value={target.path}
                  onChange={event => changeTarget({ ...target, path: event.target.value })} />
              </div>
            </div>
            <label htmlFor="remote-token">{t('仓库访问令牌', 'Repository access token')}</label>
            <input id="remote-token" autoComplete="off" type="password" ref={credential} />
            <p className="hint">
              {t('建议使用私有仓库。', 'Use a private repository if possible. ')}
              {target.provider === 'github'
                ? t('仅授予该仓库 Contents 读写权限。', 'Grant read and write access to Contents for this repository only. ')
                : t('使用仅限本项目的 api 令牌。', 'Use a token with the api scope for this project only. ')}
              {t('每次备份新增一次提交，历史版本仍保留。', 'Each backup adds a commit and keeps previous versions.')}
            </p>
          </>
        )}
        <div className="remote-remember-row">
          <label className="remote-remember">
            <input type="checkbox" checked={remember} onChange={event => {
              if (event.target.checked) setRemember(true);
              else if (saved) void forget(false);
              else setRemember(false);
            }} />{t('记住备份位置', 'Remember backup location')}
          </label>
          {(saved || unreadable) && <button type="button" className="text-button" onClick={() => void forget(true)}>{t('清除已记住的位置', 'Forget saved location')}</button>}
        </div>
        {remember && <p className="hint">{t('成功后仅在本机加密保存位置，请勿在地址或路径中包含凭据。', 'After a successful backup or restore, Auri encrypts the location and saves it only on this device. Keep credentials out of URLs and paths.')}</p>}
        {saved && destination(saved) === destination(target) && <p className="remote-destination">{t('已记住的位置：', 'Saved location: ')}{destination(saved)}</p>}
        <div className="remote-passphrase">
          <label htmlFor="remote-passphrase">{t('备份口令', 'Backup passphrase')}</label>
          <input type="password" id="remote-passphrase" ref={passphrase} autoComplete="new-password" maxLength={256} aria-describedby="remote-guidance" />
          <p id="remote-guidance" className="hint">{t('使用 12 至 256 个字符，在本机加密。此口令仅用于远程备份，忘记后无法恢复。Auri 不保存登录凭据或口令。', 'Use 12 to 256 characters. Auri encrypts your backup on this device. This passphrase is only for remote backups. If you forget it, you cannot restore your backup. Auri does not save credentials or passphrases.')}</p>
          {canBackup && <>
            <label htmlFor="remote-confirm">{t('确认备份口令（仅备份时填写）', 'Confirm passphrase (backup only)')}</label>
            <input type="password" id="remote-confirm" ref={confirmation} autoComplete="new-password" maxLength={256} />
          </>}
        </div>
        <p className="hint">
          {canBackup
            ? t(`备份全部 ${accounts.length} 个密钥，更新时须用原口令。`,
              `${accounts.length === 1 ? 'Back up 1 key' : `Back up all ${accounts.length} keys`}. Use the original passphrase for updates. `)
            : t('暂无可备份的密钥，可从远端恢复。', 'There are no keys to back up. You can restore a remote backup. ')}
          {t('操作时才申请站点访问权限。恢复前会再次确认。', 'Auri requests site access only when you back up or restore and asks for confirmation before restoring.')}
        </p>
        <div className="remote-actions">
          <button type="button" className="primary" disabled={!canBackup} onClick={() => { void transfer('backup'); }}>{t('加密备份', 'Encrypt and back up')}</button>
          <button type="button" className="remote-restore" onClick={() => { void transfer('restore'); }}>{t('从远端恢复', 'Restore from remote backup')}</button>
        </div>
      </fieldset>
      {running && <p role="status" className="status-message">{running === 'backup'
        ? t('正在加密备份…', 'Encrypting and backing up…')
        : t('正在读取并验证备份…', 'Reading and verifying backup…')}</p>}
      {error && <p role="alert" className="error-message">{error}</p>}
      {notice && <p role="status" className="status-message">{notice}</p>}
    </div>
  );
}
