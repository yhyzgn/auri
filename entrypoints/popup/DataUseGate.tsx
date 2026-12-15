import { useEffect, useRef, useState, type ReactNode } from 'react';
import { readDataUseConsent, writeDataUseConsent } from '../../lib/consent';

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
      setError('无法保存确认状态，请检查浏览器是否允许扩展页面保存本地设置。');
    }
  }

  if (accepted) return children;
  return (
    <div className="app-shell consent-shell">
      <header className="brand-header"><img className="brand-mark" src="/brand.svg" width="40" height="40" alt="Auri" /></header>
      <main className="consent-gate" aria-labelledby="consent-heading">
        <h1 id="consent-heading" ref={heading} tabIndex={-1}>了解 Auri 如何处理数据</h1>
        <aside className="notice" aria-label="重要安全提示">
          <strong>本地密钥加密保存，导出的 JSON、TXT 含明文密钥</strong>
          <p>无需主密码。加密密钥由当前浏览器配置文件保存，能使用此配置文件的人也能打开 Auri。请勿分享导出文件。卸载扩展或清除浏览器资料可能导致密钥丢失。</p>
          <p>同意后，Auri 会自动加密旧版明文密钥和已记住的备份位置。</p>
        </aside>
        <p><strong>离线验证</strong>　密钥、名称、备注、网站规则和偏好保存在本机。打开时临时读取获授权的当前网址来匹配密钥。点击验证码会检查输入框和已有值并尝试填入网页，无法填充时复制到剪贴板，其他应用可能读取。</p>
        <p><strong>网页扫码</strong>　框选后会截取整个可见网页，仅在本地识别选区。取消不截图，截图不保存、不上传，密钥需确认才保存。</p>
        <p><strong>网站图标</strong>　显示密钥卡片时，向唯一精确域名或名称完整命中的本地站点字典所指网站请求 HTTPS 图标。未配置域名也可能请求。网站可看到 IP、时间、浏览器信息和允许的 Cookie。</p>
        <p><strong>可选远程备份</strong>　仅当你手动操作并授权后，才会在本机加密并上传至所选 Google Drive、WebDAV 或 Git 仓库。服务商能看到连接与文件信息。无自动同步，不保存服务凭据或备份口令。</p>
        <details className="field-details">
          <summary>图标请求、可选授权与备份位置</summary>
          <p>图标直接请求网站，重定向服务器也可能收到请求。私有域名、localhost 和 IP 也适用。导入密钥、清空规则或设置多个域名、通配符时也可能按名称匹配字典。未知名称不猜网址。请求不含密钥、验证码、名称、备注或来源网址，图标不代表身份已验证。</p>
          <p>每个备份网站单独申请 HTTPS 授权。仅 Google Drive 需额外申请身份授权，限应用数据文件夹。勾选“记住备份位置”会在本机加密保存所选服务和公开客户端 ID、文件地址或仓库路径等位置参数，可随时清除。</p>
          <p>确认状态保存在本机。无遥测或广告，开发者不接收、出售或人工读取这些数据。</p>
        </details>
        <a className="text-button" href="/privacy.html" target="_blank" rel="noopener noreferrer">查看完整隐私政策</a>
        <label className="consent-check" htmlFor="data-use-consent">
          <input id="data-use-consent" type="checkbox" checked={checked} onChange={event => setChecked(event.target.checked)} />
          <span>我已了解本地加密的保护范围和明文导出风险，同意继续使用 Auri。</span>
        </label>
        <button type="button" className="primary full" disabled={!checked} onClick={accept}>我已了解并继续</button>
        <p className="hint">不同意可关闭此页，不会读取或删除已有密钥。</p>
        {error && <p className="error-message" role="alert">{error}</p>}
      </main>
    </div>
  );
}
