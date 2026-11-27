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
  onPreferencesChange: (value: Preferences) => void;
  management: ReactNode;
  managementAction: ReactNode;
  onSectionChange: () => void;
  initialSection?: '密钥管理' | '导入与备份';
  children?: ReactNode;
};

export function Settings({ preferences, busy, onPreferencesChange, management, managementAction, onSectionChange, initialSection = '密钥管理', children }: SettingsProps) {
  const [section, setSection] = useState<(typeof sections)[number]['name']>(initialSection);
  const heading = useRef<HTMLHeadingElement>(null);
  const [permissions, setPermissions] = useState<Browser.permissions.Permissions | null>(null);
  const [permissionsError, setPermissionsError] = useState('');
  const [openingPermissions, setOpeningPermissions] = useState(false);
  const [openError, setOpenError] = useState('');

  useEffect(() => { heading.current?.focus(); }, [section]);

  useEffect(() => {
    if (section !== '权限管理') return;
    let cancelled = false;
    setPermissions(null);
    setPermissionsError('');
    setOpenError('');
    async function loadPermissions() {
      try {
        const result = await browser.permissions.getAll();
        if (!cancelled) setPermissions(result);
      } catch (error) {
        if (!cancelled) setPermissionsError(`无法读取浏览器权限。${error instanceof Error ? error.message : '请重新打开权限管理。'}`);
      }
    }
    void loadPermissions();
    return () => { cancelled = true; };
  }, [section]);

  async function openBrowserPermissions() {
    setOpenError('');
    setOpeningPermissions(true);
    try {
      await browser.tabs.create({ url: `chrome://extensions/?id=${browser.runtime.id}` });
    } catch (error) {
      setOpenError(`无法打开浏览器权限设置。请手动前往扩展程序管理页。${error instanceof Error ? error.message : ''}`);
    } finally {
      setOpeningPermissions(false);
    }
  }

  return (
    <section className="settings" aria-labelledby="settings-heading">
      <nav className="settings-nav" aria-label="设置分类">
        {sections.map(({ name, label }) => (
          <button key={name} type="button" aria-label={name} title={name} aria-current={section === name ? 'page' : undefined}
            onClick={() => { onSectionChange(); setSection(name); }} disabled={busy || section === name}>{label}</button>
        ))}
      </nav>
      <section className="settings-content" aria-labelledby="settings-section-heading">
        <div className="settings-section-header">
          <h3 id="settings-section-heading" className="settings-section-heading" ref={heading} tabIndex={-1}>{section}</h3>
          {section === '密钥管理' && managementAction}
        </div>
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
              <input id="settings-auto-filter" type="checkbox" checked={preferences.autoFilter}
                aria-describedby="settings-auto-filter-hint"
                onChange={event => onPreferencesChange({ ...preferences, autoFilter: event.target.checked })} />
              <span>自动筛选当前网站</span>
            </label>
            <p id="settings-auto-filter-hint" className="hint">打开扩展时，按配置的网站规则筛选；未配置时按密钥名称自动匹配网站。本站没有匹配项，或关闭此设置时，显示全部密钥。</p>
          </fieldset>
        )}
        {section === '权限管理' && (
          <>
            <p className="settings-description">只在你点击 Auri 后访问当前标签页，用于匹配密钥、填充验证码，以及按你的操作框选二维码；不申请全站访问，也不向网页常驻注入脚本。</p>
            <p className="hint">activeTab 是按用户操作临时授权的机制，点击工具栏图标时生效，不需要额外的全站授权弹窗。下方“已授予”表示扩展 API 权限可用，不表示已获得所有网站或当前标签页的永久访问权。</p>
            {!permissions && !permissionsError && <p className="hint" role="status">正在读取浏览器权限…</p>}
            {permissionsError && <p className="error-message" role="alert">{permissionsError}</p>}
            {permissions && (
              <>
                <dl className="settings-permissions">
                  <div>
                    <dt>当前标签页 · activeTab <span>{permissions.permissions?.includes('activeTab') ? '已授予' : '未授予'}</span></dt>
                    <dd>仅在你点击扩展图标打开 Auri 后，临时获取当前标签页的访问权限；用于读取网站域名、填充验证码，以及框选后截取当前可见页面。跨来源导航或关闭标签页后授权失效；浏览器内部页等受限页面不支持扫描。</dd>
                  </div>
                  <div>
                    <dt>页面脚本 · scripting <span>{permissions.permissions?.includes('scripting') ? '已授予' : '未授予'}</span></dt>
                    <dd>填充时检查输入控件与关联标签、避免覆盖现有值，仅返回填充结果。扫描时临时显示框选层，仅返回选区坐标；截图和二维码识别在扩展内存中完成。不向网页传入验证密钥，操作结束后移除框选层，不常驻监听。</dd>
                  </div>
                  <div>
                    <dt>写入剪贴板 · clipboardWrite <span>{permissions.permissions?.includes('clipboardWrite') ? '已授予' : '未授予'}</span></dt>
                    <dd>页面无法填充时，将本次验证码写入剪贴板；不读取剪贴板。系统剪贴板历史或其他应用可能读取复制的验证码。</dd>
                  </div>
                </dl>
                <p className="hint">浏览器返回的网站授权：{permissions.origins?.length ? permissions.origins.join('、') : '未列出网站授权'}。</p>
              </>
            )}
            <p className="hint">以上是扩展的必要权限，不能在此单独撤销。可在浏览器的扩展程序管理页查看权限，或停用、卸载扩展。</p>
            <button type="button" className="settings-permission-button" disabled={busy || openingPermissions}
              onClick={() => { void openBrowserPermissions(); }}>{openingPermissions ? '正在打开…' : '浏览器权限设置'}</button>
            {openError && <p className="error-message" role="alert">{openError}</p>}
          </>
        )}
        {section === '关于' && (
          <div className="settings-about">
            <p><strong>Auri</strong> <span className="muted">版本 {browser.runtime.getManifest().version}</span></p>
            <p>本地密钥验证器，无需注册、登录或主密码，离线生成验证码。密钥和偏好设置默认保存在本机浏览器资料中，Auri 不会主动上传或云同步；导出的备份由你自行保管。</p>
            <p>密钥卡片可能向唯一精确域名，或名称完整命中的本地中外常用站点字典所指定的官方站点，通过 HTTPS 直接请求 favicon 图标，不使用代理；即使未配置或清空域名也可能请求。字典不改变网站匹配规则。网站及其重定向服务器可观察请求、IP 地址、时间、浏览器信息及浏览器允许的 Cookie；不发送密钥、验证码、名称、备注或来源网址。图标加载失败不影响离线生成验证码，图标不代表网站身份已验证。</p>
            <p>点击验证码会尝试填入当前页面的验证码输入框；无法填充时静默复制到剪贴板。填充时检查表单控件与关联标签，不采集其他网页正文，不把网页原有表单值回传扩展或上传。</p>
            <p>框选二维码后，临时截取当前可见网页，仅在扩展内识别选区；截图不保存、不上传。识别成功后先核对服务与验证参数，再由你确认保存密钥。</p>
            <aside className="notice" aria-label="明文存储风险">
              <strong>本地存储与备份均为明文，未加密</strong>
              <p>能访问浏览器资料或备份文件的人可能获取验证密钥。请保护设备与浏览器资料，妥善保管离线备份，不要分享或上传密钥文件；卸载扩展或清除资料可能丢失密钥。</p>
            </aside>
            <p><a className="text-button" href="/privacy.html" target="_blank" rel="noopener noreferrer">隐私政策</a></p>
            <p><a className="text-button" href="mailto:yhyzgn@gmail.com?subject=Auri%20support">帮助与反馈</a> · <a className="text-button" href="mailto:yhyzgn@gmail.com?subject=Auri%20security">私密报告安全问题</a></p>
            <p className="hint">反馈时不要发送真实密钥、验证码、账号或备份。遇到验证码不一致，请先检查系统时间是否自动同步。</p>
            <p><a className="text-button" href="/third-party-notices.txt" target="_blank" rel="noopener noreferrer">开源许可与第三方声明</a></p>
          </div>
        )}
      </section>
    </section>
  );
}
