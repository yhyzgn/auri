import { useLayoutEffect, useRef, useState } from 'react';
import { browser } from 'wxt/browser';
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

const locations = [['drive', 'Google Drive'], ['webdav', 'WebDAV'], ['github', 'Git 仓库']] as const;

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
      setError('无法读取已记住的位置。请清除后重新填写，远端文件不受影响。');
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
      setError('浏览器未能清除位置，请检查本地存储权限。');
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
      if (!result) setNotice(`已加密备份 ${accounts.length} 个密钥。${remember && !savedLocation ? '浏览器未能记住备份位置。' : ''}`);
    } catch (cause) {
      if (!operation.signal.aborted) {
        setError(cause instanceof BackupError ? cause.message : '未能确认操作结果，请检查网络、备份位置和访问权限。');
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
        <legend>备份位置</legend>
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
            <label htmlFor="remote-client">Google OAuth 客户端 ID</label>
            <input id="remote-client" autoComplete="off" spellCheck={false} placeholder="…apps.googleusercontent.com" value={target.clientId}
              onChange={event => changeTarget({ ...target, clientId: event.target.value })} />
            <p className="hint">仅访问 Google Drive 隐藏的应用数据。恢复时须使用同一 Google 账号和 OAuth 项目。</p>
            <details>
              <summary>如何配置 Google Drive？</summary>
              在 Google Cloud 启用 Drive API，配置授权同意屏幕并创建 Web 应用客户端。如处于测试阶段，请添加测试用户。将以下地址列为已获授权的重定向 URI，保留末尾斜杠。
              <code>{driveRedirect(access.extensionId)}</code>
              <p className="hint">只填写公开客户端 ID，无需客户端密钥。操作时会请求浏览器身份验证权限，并打开 Google 授权窗口。文件保存在 appDataFolder/auri-backup.json。</p>
            </details>
          </>
        ) : target.provider === 'webdav' ? (
          <>
            <label htmlFor="remote-url">WebDAV 文件地址</label>
            <input id="remote-url" type="url" autoComplete="off" spellCheck={false} placeholder="https://dav.example.com/auri-backup.json"
              value={target.url} onChange={event => changeTarget({ ...target, url: event.target.value })} />
            <p className="hint">请填写已有目录下的完整 HTTPS 文件地址。更新需服务器支持强 ETag 和条件写入。</p>
            <label htmlFor="remote-username">WebDAV 用户名</label>
            <input id="remote-username" autoComplete="off" spellCheck={false} ref={username}
              onChange={() => { if (credential.current) credential.current.value = ''; }} />
            <label htmlFor="remote-password">WebDAV 应用密码</label>
            <input id="remote-password" type="password" autoComplete="off" ref={credential} />
          </>
        ) : (
          <>
            <label htmlFor="remote-platform">托管平台</label>
            <select id="remote-platform" value={target.provider}
              onChange={event => changeTarget(initialTarget(event.target.value === 'github' ? 'github' : 'gitlab'))}>
              <option value="github">GitHub</option><option value="gitlab">GitLab</option>
            </select>
            <label htmlFor="remote-repository">仓库地址</label>
            <input id="remote-repository" type="url" spellCheck={false} autoComplete="off" value={target.repository}
              placeholder={`https://${target.provider}.com/owner/repo`}
              onChange={event => changeTarget({ ...target, repository: event.target.value })} />
            <div className="remote-pair">
              <div>
                <label htmlFor="remote-branch">已有分支</label>
                <input id="remote-branch" autoComplete="off" spellCheck={false} value={target.branch}
                  onChange={event => changeTarget({ ...target, branch: event.target.value })} />
              </div>
              <div>
                <label htmlFor="remote-path">仓库内文件路径</label>
                <input id="remote-path" autoComplete="off" spellCheck={false} value={target.path}
                  onChange={event => changeTarget({ ...target, path: event.target.value })} />
              </div>
            </div>
            <label htmlFor="remote-token">仓库访问令牌</label>
            <input id="remote-token" autoComplete="off" type="password" ref={credential} />
            <p className="hint">建议使用私有仓库。{target.provider === 'github' ? '仅授予该仓库 Contents 读写权限。' : '使用仅限本项目的 api 令牌。'}每次备份新增一次提交，历史版本仍保留。</p>
          </>
        )}
        <div className="remote-remember-row">
          <label className="remote-remember">
            <input type="checkbox" checked={remember} onChange={event => {
              if (event.target.checked) setRemember(true);
              else if (saved) void forget(false);
              else setRemember(false);
            }} />记住备份位置
          </label>
          {(saved || unreadable) && <button type="button" className="text-button" onClick={() => void forget(true)}>清除已记住的位置</button>}
        </div>
        {remember && <p className="hint">成功后仅在本机加密保存位置，请勿在地址或路径中包含凭据。</p>}
        {saved && destination(saved) === destination(target) && <p className="remote-destination">已记住的位置：{destination(saved)}</p>}
        <div className="remote-passphrase">
          <label htmlFor="remote-passphrase">备份口令</label>
          <input type="password" id="remote-passphrase" ref={passphrase} autoComplete="new-password" maxLength={256} aria-describedby="remote-guidance" />
          <p id="remote-guidance" className="hint">使用 12 至 256 个字符，在本机加密。此口令仅用于远程备份，忘记后无法恢复。Auri 不保存登录凭据或口令。</p>
          {canBackup && <>
            <label htmlFor="remote-confirm">确认备份口令（仅备份时填写）</label>
            <input type="password" id="remote-confirm" ref={confirmation} autoComplete="new-password" maxLength={256} />
          </>}
        </div>
        <p className="hint">{canBackup ? `备份全部 ${accounts.length} 个密钥，更新时须用原口令。` : '暂无可备份的密钥，可从远端恢复。'}操作时才申请站点访问权限。恢复前会再次确认。</p>
        <div className="remote-actions">
          <button type="button" className="primary" disabled={!canBackup} onClick={() => { void transfer('backup'); }}>加密备份</button>
          <button type="button" className="remote-restore" onClick={() => { void transfer('restore'); }}>从远端恢复</button>
        </div>
      </fieldset>
      {running && <p role="status" className="status-message">{running === 'backup' ? '正在加密备份…' : '正在读取并验证备份…'}</p>}
      {error && <p role="alert" className="error-message">{error}</p>}
      {notice && <p role="status" className="status-message">{notice}</p>}
    </div>
  );
}
