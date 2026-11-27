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
        <p className="eyebrow">使用前说明</p>
        <h1 id="consent-heading" ref={heading} tabIndex={-1}>了解 Auri 如何处理数据</h1>
        <p>你添加、扫码或导入的验证密钥、名称、备注及网站规则仅保存在本机，用于生成验证码、匹配网站和备份恢复；偏好设置与本次确认也仅保存在本机。</p>
        <p>同意后，打开 Auri 会临时读取获授权的当前网址来匹配密钥。点击验证码会检查页面输入框及已有值并尝试填充；无法填充时复制到剪贴板。网页会收到所填验证码，其他应用可能读取剪贴板。</p>
        <p>主动框选二维码后会临时截取整个可见网页，只在本地识别所选区域；截图不保存、不上传，取消不截图。识别结果由你确认后才保存。</p>
        <p>显示密钥卡片时，会优先向唯一精确网站域名请求 HTTPS favicon；未配置域名或使用通配符、多域名规则时，名称完整命中本地中外常用站点字典也会直接请求该站点图标，导入的密钥同样适用，无需手填域名。字典不修改匹配规则、不使用代理或远程名称查询；未知名称不猜网址。私有域名、localhost 或 IP 规则也可能发起请求。网站及其重定向服务器可看到请求、IP 地址、时间和浏览器信息，并可能按浏览器规则接收 Cookie；请求不包含密钥、验证码、名称或备注，不发送来源网址。清空域名仍可能请求字典图标；不同意请关闭或停用扩展。图标不代表身份已验证。</p>
        <p>无云同步、遥测或广告；开发者不接收这些数据，不出售数据，也不进行人工读取。</p>
        <aside className="notice" aria-label="重要安全提示">
          <strong>无需主密码，密钥和备份均为明文</strong>
          <p>能访问浏览器资料、设备或备份的人或软件可能读取密钥。请保护设备、离线备份及网站恢复码；卸载或清除浏览器资料可能导致密钥丢失。</p>
        </aside>
        <p><a className="text-button" href="/privacy.html" target="_blank" rel="noopener noreferrer">查看完整隐私政策</a></p>
        <label className="consent-check" htmlFor="data-use-consent">
          <input id="data-use-consent" type="checkbox" checked={checked} onChange={event => setChecked(event.target.checked)} />
          <span>我已了解以上数据处理方式和明文存储风险，同意继续使用 Auri。</span>
        </label>
        <button type="button" className="primary full" disabled={!checked} onClick={accept}>我已了解并继续</button>
        <p className="hint">不同意可直接关闭本页，不会读取或删除已有密钥。关闭扩展或在浏览器扩展管理页停用它可停止使用。</p>
        {error && <p className="error-message" role="alert">{error}</p>}
      </main>
      <footer className="security-footer"><span aria-hidden="true">◇</span><p>仅本地存储 · 离线生成验证码</p></footer>
    </div>
  );
}
