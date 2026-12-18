import { useEffect, useRef, useState, type ReactNode } from 'react';
import { readDataUseConsent, writeDataUseConsent } from '../../lib/consent';
import { language, t } from '../../lib/i18n';

export function DataUseGate({ children }: { children: ReactNode }) {
  const [accepted, setAccepted] = useState(readDataUseConsent);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (accepted) return;
    heading.current?.focus();
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => { document.documentElement.dataset.theme = media.matches ? 'dark' : 'light'; };
    applyTheme();
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [accepted]);

  function accept() {
    if (!checked) return;
    try {
      writeDataUseConsent();
      setAccepted(true);
    } catch {
      setError(t('无法保存确认状态，请检查浏览器是否允许扩展页面保存本地设置。', 'Could not save your consent. Check that your browser allows extension pages to save local settings.'));
    }
  }

  if (accepted) return children;
  return (
    <div className="app-shell consent-shell">
      <header className="brand-header"><img className="brand-mark" src="/brand.svg" width="40" height="40" alt="Auri" /></header>
      <main className="consent-gate" aria-labelledby="consent-heading">
        <h1 id="consent-heading" ref={heading} tabIndex={-1}>{t('了解 Auri 如何处理数据', 'How Auri handles your data')}</h1>
        <aside className="notice" aria-label={t('重要安全提示', 'Important security information')}>
          <strong>{t('本地密钥加密保存，导出的 JSON、TXT 含明文密钥', 'Auri encrypts keys locally. JSON and TXT exports contain keys in plain text.')}</strong>
          <p>{t('无需主密码。加密密钥由当前浏览器配置文件保存，能使用此配置文件的人也能打开 Auri。请勿分享导出文件。卸载扩展或清除浏览器资料可能导致密钥丢失。', 'Auri needs no master password. Your browser profile stores the encryption key. Anyone with access to this profile can open Auri. Do not share exported files. Uninstalling the extension or clearing browser data may erase your keys.')}</p>
          <p>{t('同意后，Auri 会自动加密旧版明文密钥和已记住的备份位置。', 'Once you agree, Auri automatically encrypts plain text keys from older versions and saved backup locations.')}</p>
        </aside>
        <p><strong>{t('离线验证', 'Offline verification')}</strong>{t('　密钥、名称、备注、网站规则和偏好保存在本机。打开时临时读取获授权的当前网址来匹配密钥。点击验证码会检查输入框和已有值并尝试填入网页，无法填充时复制到剪贴板，其他应用可能读取。', ' Auri stores keys, names, notes, site rules and preferences on this device. When opened with permission, Auri temporarily reads the current URL to match keys. Clicking a code checks fields and existing values and tries to fill the code. If filling fails, Auri copies it to the clipboard, where other apps may read it.')}</p>
        <p><strong>{t('网页扫码', 'QR scanning')}</strong>{t('　框选后会截取整个可见网页，仅在本地识别选区。取消不截图，截图不保存、不上传，密钥需确认才保存。', ' After you select an area, Auri captures the entire visible page and scans only the selection locally. Canceling skips capture. Auri never saves or uploads screenshots and saves keys only after you confirm.')}</p>
        <p><strong>{t('网站图标', 'Site icons')}</strong>{t('　显示密钥卡片时，向唯一精确域名或名称完整命中的本地站点字典所指网站请求 HTTPS 图标。未配置域名也可能请求。网站可看到 IP、时间、浏览器信息和允许的 Cookie。', ' When showing key cards, Auri requests icons over HTTPS using a single exact domain or an exact name match in its local site directory. Requests can occur even without a configured domain. Sites can see your IP address, request time, browser details and permitted cookies.')}</p>
        <p><strong>{t('浏览器同步：同步副本不经 Auri 额外加密', 'Browser sync: no additional Auri encryption')}</strong>{t('　在偏好中开启后，Google 或 Microsoft 的浏览器同步服务会接收可读取的密钥、名称、备注、网站规则、验证码参数和显示偏好；保护依赖浏览器账号及其同步服务。新版数据上传后，新设备确认本说明即可接收，无需旧设备响应。本机密钥仍加密保存，手动远程备份仍用独立口令加密。升级后，原已开启的同步会在你确认本说明后继续。删除也会同步，关闭本机同步不会清除其他副本。', ' When enabled in Preferences, Google or Microsoft browser sync receives readable keys, names, notes, site rules, code settings and display preferences. Protection depends on your browser account and its sync service. Once the new-format data is uploaded, a new device can receive it after accepting this notice without a response from an existing device. Local keys remain encrypted; manual remote backups still use a separate backup passphrase. Previously enabled sync resumes after you accept this updated notice. Deletions sync too; turning off sync here leaves other copies intact.')}</p>
        <p><strong>{t('可选远程备份', 'Optional remote backup')}</strong>{t('　仅当你手动操作并授权后，才会在本机加密并上传至所选 Google Drive、WebDAV 或 Git 仓库。服务商能看到连接与文件信息。不保存服务凭据或备份口令。', ' Only when you start and authorize a backup does Auri encrypt it locally and upload it to your chosen Google Drive, WebDAV server or Git repository. Providers can see connection and file details. Auri does not save service credentials or backup passwords.')}</p>
        <details className="field-details">
          <summary>{t('图标请求、可选授权与备份位置', 'Icon requests, optional permissions and backup locations')}</summary>
          <p>{t('图标直接请求网站，重定向服务器也可能收到请求。私有域名、localhost 和 IP 也适用。导入密钥、清空规则或设置多个域名、通配符时也可能按名称匹配字典。未知名称不猜网址。请求不含密钥、验证码、名称、备注或来源网址，图标不代表身份已验证。', 'Auri requests icons directly from sites, including private domains, localhost and IP addresses. Redirect servers may also receive requests. Auri may look up names in its directory when you import keys, clear rules or use multiple domains or wildcards. It never guesses URLs for unknown names. Requests exclude keys, codes, names, notes and referring URLs. Icons do not verify site identity.')}</p>
          <p>{t('每个备份网站单独申请 HTTPS 授权。仅 Google Drive 需额外申请身份授权，限应用数据文件夹。勾选“记住备份位置”会在本机加密保存所选服务和公开客户端 ID、文件地址或仓库路径等位置参数，可随时清除。', 'Auri requests HTTPS access separately for each backup site. Only Google Drive also requires identity access, limited to the app data folder. Selecting “Remember backup location” encrypts and saves the service and location details locally, including the public client ID, file URL or repository path. You can clear these at any time.')}</p>
          <p>{t('确认状态保存在本机。无遥测或广告，开发者不接收、出售或人工读取这些数据。', 'Auri saves your consent locally. There is no telemetry or advertising. The developer does not receive, sell or personally read this data.')}</p>
        </details>
        <a className="text-button" href={language === 'zh-CN' ? '/privacy.html' : '/privacy.en.html'} target="_blank" rel="noopener noreferrer">{t('查看完整隐私政策', 'Read the full privacy policy')}</a>
        <label className="consent-check" htmlFor="data-use-consent">
          <input id="data-use-consent" type="checkbox" checked={checked} onChange={event => setChecked(event.target.checked)} />
          <span>{t('我已了解本地加密的保护范围、明文导出和浏览器同步的风险，同意继续使用 Auri。', 'I understand how local encryption works and the risks of plain text exports and browser sync. I agree to continue using Auri.')}</span>
        </label>
        <button type="button" className="primary full" disabled={!checked} onClick={accept}>{t('我已了解并继续', 'Agree and continue')}</button>
        <p className="hint">{t('不同意可关闭此页，不会读取或删除已有密钥。', 'If you do not agree, close this page. Auri will not read or delete your existing keys.')}</p>
        {error && <p className="error-message" role="alert">{error}</p>}
      </main>
    </div>
  );
}
