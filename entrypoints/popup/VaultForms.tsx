import type { FormEvent } from 'react';
import { t } from '../../lib/i18n';
import { accountIcon } from '../../lib/account-presentation';
import type { Account } from '../../lib/types';

type FormProps = { busy: boolean; onSubmit: (event: FormEvent<HTMLFormElement>) => void };

function IdentityFields({ account }: { account?: Account }) {
  return (
    <>
      <label htmlFor="issuer">{t('密钥名称', 'Key name')}</label>
      <input id="issuer" name="issuer" defaultValue={account?.issuer} maxLength={200} placeholder={t('例如：邮箱服务', 'e.g. Email')} required autoComplete="off" autoFocus={!account} />
      <label htmlFor="account-label">{t('备注（可选）', 'Note (optional)')}</label>
      <input id="account-label" name="label" defaultValue={account?.label} maxLength={200} placeholder={t('用于区分同一服务的密钥', 'Tell keys for the same service apart')} autoComplete="off" />
    </>
  );
}

function DomainFields({ account }: { account?: Account }) {
  const icon = account && accountIcon(account);
  return (
    <>
      <label htmlFor="account-domains">{account ? t('网站域名', 'Website domains') : t('匹配网站（可选）', 'Match websites (optional)')}</label>
      <textarea id="account-domains" name="domains" rows={2} maxLength={26000} defaultValue={account?.domains?.join('\n')}
        placeholder={'example.com\n*.example.com'} autoComplete="off" spellCheck={false} aria-describedby="domains-hint edit-icon-hint" />
      <p id="domains-hint" className="hint">{t('每行一个域名，留空按名称匹配。', 'One domain per line. Leave blank to match by name.')}</p>
      <details className="field-details">
        <summary>{t('匹配规则与网站图标', 'Matching rules and site icons')}</summary>
        <p className="hint">{t('也可用逗号分隔，最多 100 条，不含协议、路径或端口。精确域名只匹配自身，*.example.com 只匹配各级子域名。', 'Enter up to 100 domains, separated by lines or commas. Omit protocols, paths and ports. Exact domains match only themselves. *.example.com matches only subdomains at any level.')}</p>
        <p id="edit-icon-hint" className="hint">{t('图标优先使用唯一精确域名，否则按名称完整匹配本地站点字典，清空域名后也可能请求。图标不影响匹配规则。仅在显示验证码时请求，网站可看到请求信息。', 'For icons, Auri uses a single exact domain or looks up the full key name in its local site list. Clearing the domains may still allow an icon request. Icons do not affect matching. Sites can see icon requests, which occur only when codes are shown. ')}
          {account && (icon ? <>{t('已保存的图标地址为 ', 'Saved icon URL: ')}<code>{icon}</code>{t('。', '.')}</> : t('当前设置不会请求图标。', 'Current settings prevent icon requests.'))}
        </p>
      </details>
    </>
  );
}

export function AddAccountForm({ busy, onSubmit, onScan }: FormProps & { onScan: () => void }) {
  return (
    <section className="task" aria-labelledby="add-heading">
      <h2 id="add-heading">{t('添加密钥', 'Add key')}</h2>
      <button type="button" className="secondary qr-scan-button" disabled={busy} onClick={onScan} aria-describedby="scan-hint">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M5 12h14" /></svg>{t('从网页框选二维码', 'Scan QR code on page')}
      </button>
      <p className="hint" id="scan-hint">{t('按 Esc 取消。框选后临时截取可见网页，仅本地识别选区。', 'Esc cancels. Auri briefly captures the visible page and reads only your selection locally.')}</p>
      <form onSubmit={onSubmit}>
        <fieldset disabled={busy}>
          <legend className="manual-heading">{t('或手动填写', 'Or enter manually')}</legend>
          <IdentityFields />
          <label htmlFor="account-secret">{t('设置密钥（Base32）', 'Secret key (Base32)')}</label>
          <input id="account-secret" name="secret" type="password" maxLength={1024} required autoComplete="off" spellCheck={false} autoCapitalize="characters" aria-describedby="secret-hint" />
          <p id="secret-hint" className="hint">{t('请填写服务提供的密钥，勿填登录密码或验证码。密钥在本地加密保存。', 'Enter the secret key from your service. Avoid login credentials and verification codes. Auri encrypts the key on this device.')}</p>
          <details className="field-details parameters">
            <summary>{t('验证参数', 'Code settings')}</summary>
            <div className="parameter-grid">
              <div><label htmlFor="algorithm">{t('算法', 'Algorithm')}</label><select id="algorithm" name="algorithm" defaultValue="SHA-1"><option>SHA-1</option><option>SHA-256</option><option>SHA-512</option></select></div>
              <div><label htmlFor="digits">{t('位数', 'Digits')}</label><select id="digits" name="digits" defaultValue="6"><option value="6">{t('6 位', '6 digits')}</option><option value="8">{t('8 位', '8 digits')}</option></select></div>
              <div><label htmlFor="period">{t('周期（秒）', 'Period (s)')}</label><input id="period" name="period" type="number" min={1} max={300} step={1} defaultValue={30} required /></div>
            </div>
            <p className="hint">{t('参数必须与服务提供的设置一致。', 'These settings must match the service.')}</p>
          </details>
          <DomainFields />
          <button type="submit" className="primary full">{busy ? t('正在保存…', 'Saving…') : t('保存密钥', 'Save key')}</button>
        </fieldset>
      </form>
    </section>
  );
}

export function EditAccountForm({ account, busy, onSubmit }: FormProps & { account: Account }) {
  return (
    <form onSubmit={onSubmit} aria-label={t('编辑密钥', 'Edit key')}>
      <fieldset disabled={busy}>
        <IdentityFields account={account} />
        <DomainFields account={account} />
        <button type="submit" className="primary full">{busy ? t('正在保存…', 'Saving…') : t('保存修改', 'Save changes')}</button>
      </fieldset>
    </form>
  );
}

export function RestoreForm({ busy, onSubmit }: FormProps) {
  return (
    <section className="task" aria-labelledby="restore-heading">
      <h2 id="restore-heading">{t('恢复备份', 'Restore backup')}</h2>
      <p className="notice" id="restore-warning"><strong>{t('替换全部本地密钥', 'Replace all local keys')}</strong>{t('验证后会请你确认数量。若要保留已有密钥，请返回使用“导入密钥”。', ' Confirm the key count after verification. To keep existing keys, go back and choose “Import keys”.')}</p>
      <form onSubmit={onSubmit}>
        <fieldset disabled={busy}>
          <label htmlFor="backup-file">{t('Auri 备份文件', 'Auri backup file')}</label>
          <input id="backup-file" type="file" name="backup" accept=".json,application/json" required aria-describedby="backup-limit restore-warning" autoFocus />
          <p className="hint" id="backup-limit">{t('仅支持 Auri JSON，不超过 1 MiB。文件含明文密钥，请勿分享。', 'Auri JSON only, up to 1 MiB. The file contains plaintext keys. Do not share it.')}</p>
          <button type="submit" className="primary full">{busy ? t('正在验证…', 'Verifying…') : t('验证备份并继续', 'Verify backup and continue')}</button>
        </fieldset>
      </form>
    </section>
  );
}

export function ImportForm({ busy, legacy, onSubmit }: FormProps & { legacy: boolean }) {
  return (
    <section className="task" aria-labelledby="import-heading">
      <h2 id="import-heading">{t('导入密钥', 'Import keys')}</h2>
      <p className="hint" id="import-warning">{legacy ? t('无法合并旧版加密密钥。校验通过并确认替换后，旧记录将归档保留。', 'Legacy encrypted keys cannot be merged. After verification, confirm replacement to archive the old record.') : t('全部校验通过后合并，保留已有密钥。相同密钥与验证参数只导入一次。', 'Auri verifies all keys before merging them with your existing keys. Identical secrets with the same code settings are imported only once.')}</p>
      <form onSubmit={onSubmit} aria-labelledby="import-heading">
        <fieldset disabled={busy}>
          <label htmlFor="import-file">{t('密钥文件', 'Key file')}</label>
          <input id="import-file" type="file" name="otp-file" accept=".json,application/json,.txt,text/plain" required aria-describedby="import-limit import-warning" autoFocus />
          <p className="hint" id="import-limit">{t('Auri JSON 或 Authenticator TXT（每行一个 otpauth://totp 地址）。UTF-8 编码，最多 1 MiB、1000 条密钥。', 'Auri JSON or Authenticator TXT (one otpauth://totp URL per line). UTF-8, up to 1 MiB and 1,000 keys.')}</p>
          <p className="hint">{t('导入后在本地加密保存。原文件含明文密钥，请勿分享。', 'Auri encrypts imported keys locally. The original file contains plaintext keys. Do not share it.')}</p>
          <button type="submit" className="primary full">{busy ? t('正在导入…', 'Importing…') : legacy ? t('验证并继续', 'Verify and continue') : t('合并导入', 'Merge keys')}</button>
        </fieldset>
      </form>
    </section>
  );
}
