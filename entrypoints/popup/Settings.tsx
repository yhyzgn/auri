import { useEffect, useRef, useState, type ReactNode } from 'react';
import { browser, type Browser } from 'wxt/browser';
import type { Preferences } from '../../lib/preferences';
import './settings.css';

const sections = [
  { name: '密钥管理', label: '密钥' },
  { name: '导入与备份', label: '备份' },
  { name: '偏好设置', label: '偏好' },
  { name: '权限管理', label: '权限' },
  { name: '关于', label: '关于' },
] as const;

type SettingsProps = {
  preferences: Preferences;
  busy: boolean;
  inTask: boolean;
  onPreferencesChange: (value: Preferences) => void;
  management: ReactNode;
  managementAction: ReactNode;
  onSectionChange: () => void;
  initialSection: '密钥管理' | '导入与备份';
  children: ReactNode;
};

export function Settings({ preferences, busy, inTask, onPreferencesChange, management, managementAction, onSectionChange, initialSection, children }: SettingsProps) {
  const [section, setSection] = useState<(typeof sections)[number]['name']>(initialSection);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [section]);

  return (
    <section className="settings" aria-labelledby="settings-heading">
      {!inTask && <nav className="settings-nav" aria-label="设置分类">
        {sections.map(({ name, label }) => (
          <button key={name} type="button" aria-label={name} title={name} aria-current={section === name ? 'page' : undefined}
            onClick={() => { onSectionChange(); setSection(name); }} disabled={busy || section === name}>{label}</button>
        ))}
      </nav>}
      <div className="settings-content">
        {!inTask && <div className="settings-section-header">
          <h3 ref={heading} tabIndex={-1}>{section}</h3>
          {section === '密钥管理' && managementAction}
        </div>}
        {section === '密钥管理' && management}
        {section === '导入与备份' && children}
        {section === '偏好设置' && (
          <fieldset className="settings-preferences" disabled={busy}>
            <legend className="sr-only">偏好设置</legend>
            <label htmlFor="settings-theme">外观主题</label>
            <select id="settings-theme" value={preferences.theme}
              onChange={event => onPreferencesChange({ ...preferences, theme: event.target.value as Preferences['theme'] })}>
              <option value="system">跟随系统</option>
              <option value="light">浅色</option>
              <option value="dark">深色</option>
            </select>
            <label className="settings-checkbox" htmlFor="settings-compact">
              <input id="settings-compact" type="checkbox" checked={preferences.compact}
                onChange={event => onPreferencesChange({ ...preferences, compact: event.target.checked })} />
              <span>紧凑排列</span>
            </label>
            <label className="settings-checkbox" htmlFor="settings-auto-filter">
              <input id="settings-auto-filter" type="checkbox" checked={preferences.autoFilter} aria-describedby="settings-auto-filter-hint"
                onChange={event => onPreferencesChange({ ...preferences, autoFilter: event.target.checked })} />
              <span>自动筛选当前网站</span>
            </label>
            <p id="settings-auto-filter-hint" className="hint">优先按域名规则匹配，未设置规则时按密钥名称匹配。没有匹配项或关闭筛选时显示全部密钥。</p>
          </fieldset>
        )}
        {section === '权限管理' && <Permissions />}
        {section === '关于' && <About />}
      </div>
    </section>
  );
}

const requiredPermissions = [
  ['activeTab', '当前标签页', '点击扩展时临时读取当前网址，用于匹配密钥、填充和框选截图。跨来源导航或关闭标签页后失效。'],
  ['scripting', '页面脚本', '填充时检查输入框与标签，不覆盖已填内容。扫描时显示临时框选层，仅返回选区坐标。密钥不会传给网页。'],
  ['clipboardWrite', '写入剪贴板', '无法填充时复制验证码，不读取剪贴板。系统历史或其他应用可能读取验证码。'],
] as const;

function Permissions() {
  const [grants, setGrants] = useState<Browser.permissions.Permissions | null>(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let request = 0;
    const refresh = async () => {
      const ticket = ++request;
      try {
        const result = await browser.permissions.getAll();
        if (ticket === request) setGrants(result);
      } catch {
        if (ticket === request) setError('无法读取浏览器权限，请重新打开权限管理。');
      }
    };
    void refresh();
    browser.permissions.onAdded.addListener(refresh);
    browser.permissions.onRemoved.addListener(refresh);
    return () => {
      request += 1;
      browser.permissions.onAdded.removeListener(refresh);
      browser.permissions.onRemoved.removeListener(refresh);
    };
  }, []);

  async function manage(permission?: Browser.permissions.Permissions) {
    setPending(true);
    setError('');
    try {
      if (permission) {
        if (!await browser.permissions.remove(permission)) setError('未能移除授权，请检查浏览器权限设置。');
      } else {
        await browser.tabs.create({ url: `chrome://extensions/?id=${browser.runtime.id}` });
      }
    } catch {
      setError(permission ? '未能移除授权，请检查浏览器权限设置。' : '无法打开浏览器权限设置，请手动前往扩展程序管理页。');
    } finally {
      setPending(false);
    }
  }

  const identity = grants?.permissions?.includes('identity');
  const origins = grants?.origins?.filter(origin => origin.startsWith('https://')) ?? [];
  return (
    <>
      {!grants && !error && <p className="hint" role="status">正在读取浏览器权限…</p>}
      {grants && <>
        <p className="hint">必要权限随安装授予。当前网页访问是临时授权，页面脚本不会常驻。</p>
        <div className="settings-permissions">
          {requiredPermissions.map(([key, label, hint]) => (
            <details key={key}>
              <summary>{label} · {key} <span>{grants.permissions?.includes(key) ? '已授予' : '未授予'}</span></summary>
              <p className="hint">{hint}</p>
            </details>
          ))}
        </div>
        <h3>远程备份的可选权限</h3>
        <p className="hint">手动备份或恢复时按网站申请 HTTPS 权限。仅 Google Drive 需要身份授权，访问范围限应用数据文件夹。</p>
        <div className="optional-grants">
          <div><span>identity {identity ? '已授予' : '未授予'}</span>
            {identity && <button type="button" className="text-button" disabled={pending} onClick={() => void manage({ permissions: ['identity'] })}>移除身份授权</button>}
          </div>
          {origins.length ? origins.map(origin => <div key={origin}>
            <span>{origin}</span>
            <button type="button" className="text-button" disabled={pending} aria-label={`移除 ${origin} 授权`} onClick={() => void manage({ origins: [origin] })}>移除授权</button>
          </div>) : <p className="hint">尚未授予 HTTPS 网站权限。</p>}
        </div>
        {(identity || origins.length > 0) && <p className="hint">移除浏览器授权不会删除备份。如需撤销服务端授权，请前往对应服务。</p>}
      </>}
      {error && <p className="error-message" role="alert">{error}</p>}
      <button type="button" className="secondary full" disabled={pending} onClick={() => void manage()}>浏览器权限设置</button>
    </>
  );
}

function About() {
  return (
    <div className="settings-about">
      <p><strong>Auri</strong> <span className="muted">版本 {browser.runtime.getManifest().version}</span></p>
      <p>无需注册或主密码，离线生成验证码。远程备份由你手动发起，在本机加密后上传，不自动同步。</p>
      <aside className="notice" aria-label="本地加密与导出风险">
        <strong>本地密钥加密保存，导出的 JSON、TXT 含明文密钥</strong>
        <p>密钥、名称、备注、网站规则和记住的备份位置使用 AES-256-GCM 加密。加密密钥保存在当前浏览器配置文件中，能使用此配置文件的人也能打开 Auri。</p>
        <p>请勿分享导出文件。卸载扩展或清除浏览器资料可能导致密钥丢失。</p>
      </aside>
      <details className="field-details">
        <summary>网站图标、填充与扫码</summary>
        <p>图标来自唯一精确域名，或完整名称命中的本地字典。即使清空域名也可能直接请求 HTTPS 图标。网站及其重定向服务器能看到 IP、时间、浏览器信息和允许的 Cookie。请求不含密钥、验证码、名称、备注或来源网址。图标不代表网站身份已验证。</p>
        <p>点击验证码尝试填入当前网页，无法填充时静默复制到剪贴板。网页原有表单值不会回传。框选后临时截取可见网页，仅本地识别选区，截图不保存、不上传。核对后再确认添加。</p>
      </details>
      <a className="text-button" href="/privacy.html" target="_blank" rel="noopener noreferrer">隐私政策</a>
      <a className="text-button" href="/third-party-notices.txt" target="_blank" rel="noopener noreferrer">开源许可与第三方声明</a>
      <p className="hint">验证码不一致时，请先检查系统时间。反馈时请勿发送真实密钥、验证码、账号或备份。</p>
      <div><a className="text-button" href="mailto:yhyzgn@gmail.com?subject=Auri%20support">帮助与反馈</a><a className="text-button" href="mailto:yhyzgn@gmail.com?subject=Auri%20security">私密报告安全问题</a></div>
    </div>
  );
}
