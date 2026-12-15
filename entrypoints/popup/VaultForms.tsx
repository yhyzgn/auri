import type { FormEvent } from 'react';
import { accountIcon } from '../../lib/account-presentation';
import type { Account } from '../../lib/types';

type FormProps = { busy: boolean; onSubmit: (event: FormEvent<HTMLFormElement>) => void };

function IdentityFields({ account }: { account?: Account }) {
  return (
    <>
      <label htmlFor="issuer">密钥名称</label>
      <input id="issuer" name="issuer" defaultValue={account?.issuer} maxLength={200} placeholder="例如：邮箱服务" required autoComplete="off" autoFocus={!account} />
      <label htmlFor="account-label">备注（可选）</label>
      <input id="account-label" name="label" defaultValue={account?.label} maxLength={200} placeholder="用于区分同一服务的密钥" autoComplete="off" />
    </>
  );
}

function DomainFields({ account }: { account?: Account }) {
  const icon = account && accountIcon(account);
  return (
    <>
      <label htmlFor="account-domains">{account ? '网站域名' : '匹配网站（可选）'}</label>
      <textarea id="account-domains" name="domains" rows={2} maxLength={26000} defaultValue={account?.domains?.join('\n')}
        placeholder={'example.com\n*.example.com'} autoComplete="off" spellCheck={false} aria-describedby="domains-hint edit-icon-hint" />
      <p id="domains-hint" className="hint">每行一个域名，留空按名称匹配。</p>
      <details className="field-details">
        <summary>匹配规则与网站图标</summary>
        <p className="hint">也可用逗号分隔，最多 100 条，不含协议、路径或端口。精确域名只匹配自身，*.example.com 只匹配各级子域名。</p>
        <p id="edit-icon-hint" className="hint">图标优先使用唯一精确域名，否则按名称完整匹配本地站点字典，清空域名后也可能请求。图标不影响匹配规则。仅在显示验证码时请求，网站可看到请求信息。
          {account && (icon ? <>已保存的图标地址为 <code>{icon}</code>。</> : '当前设置不会请求图标。')}
        </p>
      </details>
    </>
  );
}

export function AddAccountForm({ busy, onSubmit, onScan }: FormProps & { onScan: () => void }) {
  return (
    <section className="task" aria-labelledby="add-heading">
      <h2 id="add-heading">添加密钥</h2>
      <button type="button" className="secondary qr-scan-button" disabled={busy} onClick={onScan} aria-describedby="scan-hint">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M5 12h14" /></svg>从网页框选二维码
      </button>
      <p className="hint" id="scan-hint">按 Esc 取消。框选后临时截取可见网页，仅本地识别选区。</p>
      <form onSubmit={onSubmit}>
        <fieldset disabled={busy}>
          <legend className="manual-heading">或手动填写</legend>
          <IdentityFields />
          <label htmlFor="account-secret">设置密钥（Base32）</label>
          <input id="account-secret" name="secret" type="password" maxLength={1024} required autoComplete="off" spellCheck={false} autoCapitalize="characters" aria-describedby="secret-hint" />
          <p id="secret-hint" className="hint">请填写服务提供的密钥，勿填登录密码或验证码。密钥在本地加密保存。</p>
          <details className="field-details parameters">
            <summary>验证参数</summary>
            <div className="parameter-grid">
              <div><label htmlFor="algorithm">算法</label><select id="algorithm" name="algorithm" defaultValue="SHA-1"><option>SHA-1</option><option>SHA-256</option><option>SHA-512</option></select></div>
              <div><label htmlFor="digits">位数</label><select id="digits" name="digits" defaultValue="6"><option value="6">6 位</option><option value="8">8 位</option></select></div>
              <div><label htmlFor="period">周期（秒）</label><input id="period" name="period" type="number" min={1} max={300} step={1} defaultValue={30} required /></div>
            </div>
            <p className="hint">参数必须与服务提供的设置一致。</p>
          </details>
          <DomainFields />
          <button type="submit" className="primary full">{busy ? '正在保存…' : '保存密钥'}</button>
        </fieldset>
      </form>
    </section>
  );
}

export function EditAccountForm({ account, busy, onSubmit }: FormProps & { account: Account }) {
  return (
    <form onSubmit={onSubmit} aria-label="编辑密钥">
      <fieldset disabled={busy}>
        <IdentityFields account={account} />
        <DomainFields account={account} />
        <button type="submit" className="primary full">{busy ? '正在保存…' : '保存修改'}</button>
      </fieldset>
    </form>
  );
}

export function RestoreForm({ busy, onSubmit }: FormProps) {
  return (
    <section className="task" aria-labelledby="restore-heading">
      <h2 id="restore-heading">恢复备份</h2>
      <p className="notice" id="restore-warning"><strong>替换全部本地密钥</strong>验证后会请你确认数量。若要保留已有密钥，请返回使用“导入密钥”。</p>
      <form onSubmit={onSubmit}>
        <fieldset disabled={busy}>
          <label htmlFor="backup-file">Auri 备份文件</label>
          <input id="backup-file" type="file" name="backup" accept=".json,application/json" required aria-describedby="backup-limit restore-warning" autoFocus />
          <p className="hint" id="backup-limit">仅支持 Auri JSON，不超过 1 MiB。文件含明文密钥，请勿分享。</p>
          <button type="submit" className="primary full">{busy ? '正在验证…' : '验证备份并继续'}</button>
        </fieldset>
      </form>
    </section>
  );
}

export function ImportForm({ busy, legacy, onSubmit }: FormProps & { legacy: boolean }) {
  return (
    <section className="task" aria-labelledby="import-heading">
      <h2 id="import-heading">导入密钥</h2>
      <p className="hint" id="import-warning">{legacy ? '无法合并旧版加密密钥。校验通过并确认替换后，旧记录将归档保留。' : '全部校验通过后合并，保留已有密钥。相同密钥与验证参数只导入一次。'}</p>
      <form onSubmit={onSubmit} aria-labelledby="import-heading">
        <fieldset disabled={busy}>
          <label htmlFor="import-file">密钥文件</label>
          <input id="import-file" type="file" name="otp-file" accept=".json,application/json,.txt,text/plain" required aria-describedby="import-limit import-warning" autoFocus />
          <p className="hint" id="import-limit">Auri JSON 或 Authenticator TXT（每行一个 otpauth://totp 地址）。UTF-8 编码，最多 1 MiB、1000 条密钥。</p>
          <p className="hint">导入后在本地加密保存。原文件含明文密钥，请勿分享。</p>
          <button type="submit" className="primary full">{busy ? '正在导入…' : legacy ? '验证并继续' : '合并导入'}</button>
        </fieldset>
      </form>
    </section>
  );
}
