import { useEffect, useRef, useState, type ReactNode } from 'react';
import { browser, type Browser } from 'wxt/browser';
import { language, readLanguagePreference, writeLanguagePreference, t, type LanguagePreference } from '../../lib/i18n';
import type { Preferences } from '../../lib/preferences';
import type { SyncStatus } from '../../lib/sync-client';
import { ConfirmationDialog } from './ConfirmationDialog';
import './settings.css';

const sections = [
  { name: '密钥管理', label: t('密钥', 'Keys') },
  { name: '导入与备份', label: t('备份', 'Backup') },
  { name: '偏好设置', label: t('偏好', 'Prefs') },
  { name: '权限管理', label: t('权限', 'Access') },
  { name: '关于', label: t('关于', 'About') },
] as const;

const sectionTitles = {
  密钥管理: t('密钥管理', 'Keys'),
  导入与备份: t('导入与备份', 'Import & backup'),
  偏好设置: t('偏好设置', 'Preferences'),
  权限管理: t('权限管理', 'Permissions'),
  关于: t('关于', 'About'),
};

type SettingsProps = {
  preferences: Preferences;
  sync?: SyncStatus;
  syncPending: boolean;
  syncUnavailable: boolean;
  onSyncChange: (enabled: boolean) => void;
  busy: boolean;
  inTask: boolean;
  onPreferencesChange: (value: Preferences) => void;
  management: ReactNode;
  managementAction: ReactNode;
  onSectionChange: () => void;
  initialSection: '密钥管理' | '导入与备份' | '偏好设置';
  children: ReactNode;
};

const syncMessages = {
  idle: t('在第一台设备上开启。其他新设备确认数据使用说明后可自动加入。', 'Turn on sync on your first device. New devices can join automatically once you accept the data use notice.'),
  waiting: t('同步数据尚未接收完整，保留本机密钥并等待浏览器继续传输。', 'Sync data has not fully arrived. Local keys are preserved while the browser continues delivery.'),
  legacy: t('发现旧版加密同步数据。请先在持有密钥的设备更新 Auri，并确认新版说明后上传。不要卸载或清空原设备。', 'Found legacy encrypted sync data. Update Auri on a device holding your keys, accept the new notice and let it upload. Do not uninstall or clear that device.'),
  ready: t('已写入浏览器同步区。其他设备的接收时间由浏览器决定。', 'Saved to browser sync storage. Your browser determines when other devices receive updates.'),
  capacity: t('同步空间不足（上限约 100 KB），本机数据已保留。请另存备份。', 'Sync storage is full (about 100 KB). Your local data is intact. Save a separate backup.'),
  error: t('同步暂未完成，已保留本机数据。请检查浏览器同步设置，稍后自动重试。', 'Sync is incomplete. Your local data is intact. Check your browser sync settings. Auri will retry automatically.'),
  missing: t('找不到原来的同步记录，已暂停上传。请检查是否切换了浏览器账号。', 'Uploads are paused because Auri could not find your previous sync data. Check whether you switched browser accounts.'),
};

export function Settings({ preferences, sync, syncPending, syncUnavailable, onSyncChange, busy, inTask, onPreferencesChange, management, managementAction, onSectionChange, initialSection, children }: SettingsProps) {
  const [section, setSection] = useState<(typeof sections)[number]['name']>(initialSection);
  const heading = useRef<HTMLHeadingElement>(null);
  const [languageError, setLanguageError] = useState('');
  const [syncConsent, setSyncConsent] = useState(false);
  useEffect(() => { heading.current?.focus(); }, [section]);

  function changeLanguage(value: LanguagePreference) {
    try {
      writeLanguagePreference(value);
      const url = new URL(window.location.href);
      url.searchParams.set('settings', '1');
      url.searchParams.set('section', 'preferences');
      window.history.replaceState(null, '', url);
      window.location.reload();
    } catch {
      setLanguageError(t('无法保存语言设置，请检查浏览器本地存储权限。', 'Could not save your language. Check local storage permissions.'));
    }
  }

  return (
    <section className="settings" aria-labelledby="settings-heading">
      {!inTask && <nav className="settings-nav" aria-label={t('设置分类', 'Settings sections')}>
        {sections.map(({ name, label }) => (
          <button key={name} type="button" aria-label={sectionTitles[name]} title={sectionTitles[name]} aria-current={section === name ? 'page' : undefined}
            onClick={() => { onSectionChange(); setSection(name); }} disabled={busy || section === name}>{label}</button>
        ))}
      </nav>}
      <div className="settings-content">
        {!inTask && <div className="settings-section-header">
          <h3 ref={heading} tabIndex={-1}>{sectionTitles[section]}</h3>
          {section === '密钥管理' && managementAction}
        </div>}
        {section === '密钥管理' && management}
        {section === '导入与备份' && children}
        {section === '偏好设置' && (
          <fieldset className="settings-preferences" disabled={busy}>
            <legend className="sr-only">{sectionTitles[section]}</legend>
            <label htmlFor="settings-language">{t('界面语言', 'Language')}</label>
            <select id="settings-language" value={readLanguagePreference()}
              onChange={event => changeLanguage(event.target.value as LanguagePreference)}>
              <option value="system">{t('跟随浏览器', 'Use browser language')}</option>
              <option value="zh-CN">{t('简体中文', 'Chinese (Simplified)')}</option>
              <option value="en">English</option>
            </select>
            {languageError && <p className="error-message" role="alert">{languageError}</p>}
            <label htmlFor="settings-theme">{t('外观主题', 'Theme')}</label>
            <select id="settings-theme" value={preferences.theme}
              onChange={event => onPreferencesChange({ ...preferences, theme: event.target.value as Preferences['theme'] })}>
              <option value="system">{t('跟随系统', 'Use system theme')}</option>
              <option value="light">{t('浅色', 'Light')}</option>
              <option value="dark">{t('深色', 'Dark')}</option>
            </select>
            <label className="settings-checkbox" htmlFor="settings-compact">
              <input id="settings-compact" type="checkbox" checked={preferences.compact}
                onChange={event => onPreferencesChange({ ...preferences, compact: event.target.checked })} />
              <span>{t('紧凑排列', 'Compact layout')}</span>
            </label>
            <label className="settings-checkbox" htmlFor="settings-auto-filter">
              <input id="settings-auto-filter" type="checkbox" checked={preferences.autoFilter} aria-describedby="settings-auto-filter-hint"
                onChange={event => onPreferencesChange({ ...preferences, autoFilter: event.target.checked })} />
              <span>{t('自动筛选当前网站', 'Automatically filter by current site')}</span>
            </label>
            <p id="settings-auto-filter-hint" className="hint">{t('优先按域名规则匹配，未设置规则时按密钥名称匹配。没有匹配项或关闭筛选时显示全部密钥。', 'Auri matches domain rules first and uses the key name if no rules are set. All keys appear if nothing matches or filtering is off.')}</p>
            <label className="settings-checkbox">
              <input type="checkbox" checked={sync?.mode === 'on'} disabled={syncPending || (!sync && !syncUnavailable)}
                aria-describedby="sync-status sync-help" onChange={event => event.target.checked ? setSyncConsent(true) : onSyncChange(false)} />
              <span>{t('浏览器同步', 'Browser sync')}</span>
            </label>
            <p className="hint" role="status" id="sync-status">{syncUnavailable ? t('无法连接同步服务，请重新打开扩展。', 'Could not connect to sync. Reopen the extension.')
              : syncPending || !sync ? t('正在检查同步状态…', 'Checking sync status…')
              : sync.mode === 'off' ? t('本机同步已关闭。现有本机和云端副本都会保留。', 'Sync is off on this device. Existing local and cloud copies are preserved.') : syncMessages[sync.state]}</p>
            <p className="hint" id="sync-help">{t('请在同一浏览器账号下开启扩展同步。同步副本不经 Auri 额外加密，保护依赖浏览器账号与同步服务；本机密钥仍加密保存。数据上传后，新设备接收无需旧设备响应。删除也会同步。Chrome 与 Edge 各自独立。', 'Enable extension sync with the same browser account on each device. Sync copies have no additional Auri encryption and rely on your browser account and sync service; local keys remain encrypted. Once uploaded, a new device can receive data without a response from an existing device. Deletions sync too. Chrome and Edge sync separately.')}</p>
            {sync?.mode === 'auto' && <button type="button" className="text-button" disabled={syncPending} onClick={() => onSyncChange(false)}>{t('不自动加入同步', 'Disable automatic enrollment in sync')}</button>}
          </fieldset>
        )}
        {section === '权限管理' && <Permissions />}
        {section === '关于' && <About />}
      </div>
      <ConfirmationDialog open={syncConsent} title={t('开启浏览器同步？', 'Enable browser sync?')}
        onCancel={() => setSyncConsent(false)} onConfirm={() => { setSyncConsent(false); onSyncChange(true); }}
        confirmLabel={t('开启同步', 'Enable sync')} disabled={syncPending || busy}>
          <p><strong>{t('同步副本不经 Auri 额外加密。', 'Sync copies have no additional Auri encryption.')}</strong>{t(' Google 或 Microsoft 的浏览器同步服务会接收可读取的密钥、名称、备注、网站规则、验证码参数和显示偏好。保护依赖浏览器账号及其同步服务。', ' Google or Microsoft browser sync receives readable keys, names, notes, site rules, code settings and display preferences. Protection depends on your browser account and its sync service.')}</p>
          <p>{t('数据上传后，同一浏览器账号下的新设备确认说明即可接收，无需旧设备响应。本机密钥与手动远程备份的加密方式不变。', 'Once uploaded, new devices using the same browser account can receive data after accepting the notice, without a response from an existing device. Local key encryption and manual encrypted backups are unchanged.')}</p>
          <p><strong>{t('删除和恢复操作也会同步到其他设备。', 'Deletions and restores also sync to your other devices.')}</strong></p>
          <p>{t('请只在自己的浏览器资料中开启，并另存备份。关闭本机同步不会删除本机、云端或其他设备上的副本。', 'Only enable sync in your own browser profile and keep a separate backup. Turning off sync on this device leaves local, cloud and other device copies intact.')}</p>
      </ConfirmationDialog>
    </section>
  );
}

const requiredPermissions = [
  ['activeTab', t('当前标签页', 'Active tab'), t('点击扩展时临时读取当前网址，用于匹配密钥、填充和框选截图。跨来源导航或关闭标签页后失效。', 'Clicking Auri temporarily grants access to the current URL for matching keys, filling codes and selecting a screenshot area. Access ends when you navigate to a different origin or close the tab.')],
  ['scripting', t('页面脚本', 'Page scripts'), t('填充时检查输入框与标签，不覆盖已填内容。扫描时显示临时框选层，仅返回选区坐标。密钥不会传给网页。', 'Auri checks fields and labels without overwriting existing values. During scanning, a temporary overlay returns only the selection coordinates. Auri never sends secret keys to the page.')],
  ['clipboardWrite', t('写入剪贴板', 'Copy codes'), t('无法填充时复制验证码，不读取剪贴板。系统历史或其他应用可能读取验证码。', 'Auri copies codes when it cannot fill them. It never reads the clipboard. Clipboard history or other apps may access copied codes.')],
  ['storage', t('浏览器同步存储', 'Sync storage'), t('保存本机同步状态，使用浏览器账号传递可读取的密钥和显示偏好；同步副本不经 Auri 额外加密。', 'Auri saves sync status locally and transfers readable keys and display preferences through your browser account, without additional Auri encryption.')],
  ['alarms', t('定时检查同步', 'Sync checks'), t('开启同步后在后台检查更新、重试未完成的同步。', 'When sync is on, Auri checks for updates in the background and retries incomplete syncs.')],
] as const;

const removeError = t('未能移除授权，请检查浏览器权限设置。', 'Could not remove access. Check your browser permission settings.');
const granted = t('已授予', 'Granted');
const notGranted = t('未授予', 'Not granted');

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
        if (ticket === request) setError(t('无法读取浏览器权限，请重新打开权限管理。', 'Could not read browser permissions. Reopen Permissions.'));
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
        if (!await browser.permissions.remove(permission)) setError(removeError);
      } else {
        await browser.tabs.create({ url: `chrome://extensions/?id=${browser.runtime.id}` });
      }
    } catch {
      setError(permission ? removeError : t('无法打开浏览器权限设置，请手动前往扩展程序管理页。', 'Could not open browser permission settings. Open the extensions page in your browser.'));
    } finally {
      setPending(false);
    }
  }

  const identity = grants?.permissions?.includes('identity');
  const origins = grants?.origins?.filter(origin => origin.startsWith('https://')) ?? [];
  return (
    <>
      {!grants && !error && <p className="hint" role="status">{t('正在读取浏览器权限…', 'Reading browser permissions…')}</p>}
      {grants && <>
        <p className="hint">{t('必要权限随安装授予。当前网页访问是临时授权，页面脚本不会常驻。', 'Installation grants the required permissions. Access to the current page is temporary. Page scripts run only when needed.')}</p>
        <div className="settings-permissions">
          {requiredPermissions.map(([key, label, hint]) => (
            <details key={key}>
              <summary>{label} · {key} <span>{grants.permissions?.includes(key) ? granted : notGranted}</span></summary>
              <p className="hint">{hint}</p>
            </details>
          ))}
        </div>
        <h3>{t('远程备份的可选权限', 'Optional permissions for remote backup')}</h3>
        <p className="hint">{t('手动备份或恢复时按网站申请 HTTPS 权限。仅 Google Drive 需要身份授权，访问范围限应用数据文件夹。', 'Auri requests HTTPS access for each site when you manually back up or restore. Only Google Drive requires identity access, limited to the app data folder.')}</p>
        <div className="optional-grants">
          <div><span>identity {identity ? granted : notGranted}</span>
            {identity && <button type="button" className="text-button" disabled={pending} onClick={() => void manage({ permissions: ['identity'] })}>{t('移除身份授权', 'Remove identity access')}</button>}
          </div>
          {origins.length ? origins.map(origin => <div key={origin}>
            <span>{origin}</span>
            <button type="button" className="text-button" disabled={pending} aria-label={t(`移除 ${origin} 授权`, `Remove access to ${origin}`)} onClick={() => void manage({ origins: [origin] })}>{t('移除授权', 'Remove access')}</button>
          </div>) : <p className="hint">{t('尚未授予 HTTPS 网站权限。', 'No HTTPS site permissions granted yet.')}</p>}
        </div>
        {(identity || origins.length > 0) && <p className="hint">{t('移除浏览器授权不会删除备份。如需撤销服务端授权，请前往对应服务。', 'Removing browser permissions keeps your backups intact. To revoke access on the server, visit the service directly.')}</p>}
      </>}
      {error && <p className="error-message" role="alert">{error}</p>}
      <button type="button" className="secondary full" disabled={pending} onClick={() => void manage()}>{t('浏览器权限设置', 'Browser permission settings')}</button>
    </>
  );
}

function About() {
  return (
    <div className="settings-about">
      <p><strong>Auri</strong> <span className="muted">{t('版本', 'Version')} {browser.runtime.getManifest().version}</span></p>
      <p>{t('无需主密码，离线生成验证码。可在偏好设置中开启浏览器同步。远程备份需另行手动创建。', 'Auri generates codes offline without a master password. You can enable browser sync in Preferences. You must create remote backups manually.')}</p>
      <aside className="notice" aria-label={t('本地加密与导出风险', 'Local encryption and export risks')}>
        <strong>{t('本地密钥加密保存，导出的 JSON、TXT 含明文密钥', 'Auri encrypts keys locally. JSON and TXT exports contain keys in plain text.')}</strong>
        <p>{t('密钥、名称、备注、网站规则和记住的备份位置使用 AES-256-GCM 加密。加密密钥保存在当前浏览器配置文件中，能使用此配置文件的人也能打开 Auri。', 'Auri uses AES-256-GCM to encrypt keys, names, notes, site rules and saved backup locations. Your browser profile stores the encryption key. Anyone with access to this profile can open Auri.')}</p>
        <p>{t('请勿分享导出文件。卸载扩展或清除浏览器资料可能导致密钥丢失。', 'Do not share exported files. Uninstalling the extension or clearing browser data may erase your keys.')}</p>
      </aside>
      <details className="field-details">
        <summary>{t('网站图标、填充与扫码', 'Site icons, code filling and QR scanning')}</summary>
        <p>{t('图标来自唯一精确域名，或完整名称命中的本地字典。即使清空域名也可能直接请求 HTTPS 图标。网站及其重定向服务器能看到 IP、时间、浏览器信息和允许的 Cookie。请求不含密钥、验证码、名称、备注或来源网址。图标不代表网站身份已验证。', 'Auri uses a single exact domain or an exact name match in its local site directory to request icons directly over HTTPS, even if you clear the domain. Sites and redirect servers can see your IP address, request time, browser details and permitted cookies. Requests exclude keys, codes, names, notes and referring URLs. Icons do not verify site identity.')}</p>
        <p>{t('点击验证码尝试填入当前网页，无法填充时静默复制到剪贴板。网页原有表单值不会回传。框选后临时截取可见网页，仅本地识别选区，截图不保存、不上传。核对后再确认添加。', 'Click a code to fill it on the current page. If filling fails, Auri silently copies it to the clipboard. The page never sends existing form values back to Auri. After you select an area, Auri captures the visible page and scans only the selection locally. It never saves or uploads the screenshot. Review the key before adding it.')}</p>
      </details>
      <a className="text-button" href={language === 'zh-CN' ? '/privacy.html' : '/privacy.en.html'} target="_blank" rel="noopener noreferrer">{t('隐私政策', 'Privacy policy')}</a>
      <a className="text-button" href="/third-party-notices.txt" target="_blank" rel="noopener noreferrer">{t('开源许可与第三方声明', 'Open source licenses and third-party notices')}</a>
      <p className="hint">{t('验证码不一致时，请先检查系统时间。反馈时请勿发送真实密钥、验证码、账号或备份。', 'If codes do not match, check your system clock first. Never include real keys, codes, account details or backups in feedback.')}</p>
      <div><a className="text-button" href="mailto:yhyzgn@gmail.com?subject=Auri%20support">{t('帮助与反馈', 'Help and feedback')}</a><a className="text-button" href="mailto:yhyzgn@gmail.com?subject=Auri%20security">{t('私密报告安全问题', 'Report a security issue privately')}</a></div>
    </div>
  );
}
