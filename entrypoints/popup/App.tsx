import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { browser } from 'wxt/browser';
import { createAccount, generateTotp } from '../../lib/otp';
import { mergeImportedAccounts, parseOtpText } from '../../lib/import';
import { readVault, recoverVault, writeVault } from '../../lib/storage';
import { parseBackup, serializeBackup } from '../../lib/vault';
import type { Account, Algorithm, VaultRecord } from '../../lib/types';
import { matchesAccountDomain, parseDomainRules } from '../../lib/domains';
import { fillOtpInput } from '../../lib/fill';
import { DEFAULT_PREFERENCES, readPreferences, writePreferences, type Preferences } from '../../lib/preferences';
import { Settings } from './Settings';
import { AccountCard } from './AccountCard';
import { AddAccountForm, DomainRulesForm, ImportForm, RestoreForm } from './VaultForms';

const MAX_FILE_BYTES = 1024 * 1024;

function downloadJson(text: string, prefix: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${prefix}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  document.body.append(anchor);
  try { anchor.click(); }
  finally {
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

async function readTextFile(file: File, label: string) {
  if (file.size > MAX_FILE_BYTES) throw new Error(`${label}不能超过 1 MiB。`);
  const bytes = await file.arrayBuffer();
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { throw new Error(`${label}必须使用 UTF-8 编码。`); }
}

export default function App() {
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading');
  const [stored, setStored] = useState<VaultRecord | null>(null);
  const storedRef = useRef<VaultRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const alive = useRef(true);
  const epoch = useRef(0);
  const [panel, setPanel] = useState<'add' | 'import' | 'restore' | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('import') === '1' ? 'import' : params.get('restore') === '1' ? 'restore' : null;
  });
  const [view, setView] = useState<'accounts' | 'settings'>(() =>
    ['import', 'restore', 'settings'].some(key => new URLSearchParams(window.location.search).get(key) === '1') ? 'settings' : 'accounts');
  const [preferences, setPreferences] = useState<Preferences>(DEFAULT_PREFERENCES);
  const [site, setSite] = useState<{ host: string | null; tabId: number | null }>({ host: null, tabId: null });
  const [scope, setScope] = useState<'site' | 'all'>('site');
  const [selectedId, setSelectedId] = useState('');
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const settingsButton = useRef<HTMLButtonElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const legacy = stored && !('format' in stored) ? stored : null;
  const accounts = stored && 'accounts' in stored ? stored.accounts : [];
  const selected = accounts.find(account => account.id === selectedId) ?? accounts[0] ?? null;
  const usable = phase === 'ready' && !legacy;

  function valid(ticket: number) {
    return alive.current && epoch.current === ticket;
  }

  async function perform(action: (ticket: number) => Promise<void>) {
    if (busyRef.current || !valid(epoch.current)) return;
    const ticket = epoch.current;
    busyRef.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try { await action(ticket); }
    catch (cause) {
      if (valid(ticket)) setError(cause instanceof Error ? cause.message : '操作未完成，请重试。');
    } finally {
      busyRef.current = false;
      if (alive.current) setBusy(false);
    }
  }

  async function load() {
    if (busyRef.current) return;
    const ticket = ++epoch.current;
    busyRef.current = true;
    setBusy(true);
    setPhase('loading');
    setError('');
    setNotice('');
    try {
      const value = await readVault();
      if (!valid(ticket)) return;
      storedRef.current = value;
      setStored(value);
      setPhase('ready');
    } catch (cause) {
      if (!valid(ticket)) return;
      setPhase('error');
      setError(cause instanceof Error ? cause.message : '无法读取本地保险库。');
    } finally {
      busyRef.current = false;
      if (alive.current) setBusy(false);
    }
  }

  useEffect(() => {
    alive.current = true;
    void load();
    try { setPreferences(readPreferences()); }
    catch (cause) { setError(cause instanceof Error ? cause.message : '无法读取偏好设置。'); }
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => {
      alive.current = false;
      epoch.current += 1;
      storedRef.current = null;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => { document.documentElement.dataset.theme = preferences.theme === 'system' ? (media.matches ? 'dark' : 'light') : preferences.theme; };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [preferences.theme]);

  useEffect(() => {
    let cancelled = false;
    let request = 0;
    async function refreshSite() {
      const ticket = ++request;
      try {
        const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
        if (cancelled || request !== ticket) return;
        const url = tab?.url ? new URL(tab.url) : null;
        const host = url && (url.protocol === 'http:' || url.protocol === 'https:') ? url.hostname : null;
        setSite({ host, tabId: typeof tab?.id === 'number' ? tab.id : null });
      } catch {
        if (!cancelled && request === ticket) setSite({ host: null, tabId: null });
      }
    }
    const refresh = () => { void refreshSite(); };
    const updated = (_id: number, change: { status?: string; url?: string }) => {
      if (change.status === 'complete' || change.url) refresh();
    };
    refresh();
    browser.tabs.onActivated.addListener(refresh);
    browser.tabs.onUpdated.addListener(updated);
    return () => {
      cancelled = true;
      browser.tabs.onActivated.removeListener(refresh);
      browser.tabs.onUpdated.removeListener(updated);
    };
  }, []);

  useEffect(() => { setScope('site'); }, [site.host]);

  function savePreferences(next: Preferences) {
    if (busyRef.current) return;
    try {
      writePreferences(next);
      setPreferences(next);
      setError('');
      setNotice('偏好设置已保存。');
    } catch (cause) { setError(cause instanceof Error ? cause.message : '偏好设置未能保存。'); }
  }

  function openSettings() {
    setPanel(null);
    setView('settings');
  }

  async function persist(next: Account[], ticket: number, recovering = false) {
    let result;
    try {
      result = recovering
        ? await recoverVault(next)
        : await writeVault(next, storedRef.current?.revision ?? null);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : '本地保存失败。';
      throw new Error(`${message} 未确认保存，请关闭并重新打开 Auri 后检查。`);
    }
    if (!valid(ticket)) return false;
    storedRef.current = result;
    setStored(result);
    setPhase('ready');
    return true;
  }

  function startQrScan() {
    if (!usable) return;
    void perform(async ticket => {
      const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
      if (!valid(ticket)) return;
      if (typeof tab?.id !== 'number' || !tab.url || !/^https?:\/\//.test(tab.url)) {
        throw new Error('请先打开包含二维码的网页，再点击工具栏中的 Auri 进行框选。浏览器内部页和扩展页面不支持扫描。');
      }
      await browser.tabs.create({ windowId: tab.windowId, active: false,
        url: browser.runtime.getURL('/scan.html') + `?tab=${tab.id}` });
      if (!await browser.tabs.getCurrent()) window.close();
    });
  }

  function submitAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!usable) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    void perform(async ticket => {
      const account = createAccount({
        issuer: String(data.get('issuer') ?? ''), label: String(data.get('label') ?? ''),
        secret: String(data.get('secret') ?? ''), algorithm: String(data.get('algorithm')) as Algorithm,
        digits: Number(data.get('digits')) as 6 | 8, period: Number(data.get('period')),
        domains: parseDomainRules(String(data.get('domains') ?? '')),
      });
      if (!await persist([...accounts, account], ticket)) return;
      form.reset();
      setPanel(null);
      setSelectedId(account.id);
      setScope('all');
      setNotice('密钥已保存。');
      requestAnimationFrame(() => addButton.current?.focus());
    });
  }

  function removeAccount(account: Account) {
    if (!usable || busyRef.current) return;
    if (!window.confirm(`删除「${account.issuer}${account.label ? ` · ${account.label}` : ''}」？\n此操作会移除本地验证密钥，无法撤销。请先确认你仍能登录此服务。`)) return;
    void perform(async ticket => {
      if (!await persist(accounts.filter(item => item.id !== account.id), ticket)) return;
      setSelectedId('');
      setNotice('密钥已删除并保存。');
      requestAnimationFrame(() => addButton.current?.focus());
    });
  }

  function submitDomains(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!usable || !selected) return;
    const text = String(new FormData(event.currentTarget).get('domains') ?? '');
    void perform(async ticket => {
      const domains = parseDomainRules(text);
      if (!await persist(accounts.map(account => account.id === selected.id ? { ...account, domains } : account), ticket)) return;
      setNotice('匹配网站已保存。');
      requestAnimationFrame(() => addButton.current?.focus());
    });
  }

  function fillAccount(account: Account) {
    if (!usable) return;
    void perform(async ticket => {
      let code = '';
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const time = Date.now();
        code = await generateTotp(account, time);
        if (!valid(ticket)) return;
        if (Math.floor(time / (account.period * 1000)) === Math.floor(Date.now() / (account.period * 1000))) break;
        code = '';
      }
      if (!code) throw new Error('验证码刚刚更新，请再次点击填充。');
      if (!valid(ticket)) return;
      let filled = false;
      if (site.tabId !== null) {
        try {
          const [result] = await browser.scripting.executeScript({ target: { tabId: site.tabId }, func: fillOtpInput, args: [code] });
          filled = result?.result === true;
        } catch { /* restricted pages use the clipboard fallback */ }
      }
      if (!filled) {
        try { await navigator.clipboard.writeText(code); }
        catch { throw new Error('当前页面没有可自动填充的输入框，且无法写入剪贴板。'); }
      }
    });
  }

  function exportBackup() {
    if (!usable) return;
    void perform(async () => {
      downloadJson(serializeBackup(accounts), 'auri-backup');
      setNotice('已请求下载备份，请在浏览器下载记录中确认。备份含明文密钥，请妥善保管，勿分享或上传。');
    });
  }

  function exportLegacy() {
    if (!legacy || phase !== 'ready') return;
    void perform(async () => {
      downloadJson(JSON.stringify(legacy.envelope), 'auri-legacy-encrypted-backup');
      setNotice('已请求下载原加密备份，请在浏览器下载记录中确认。此文件仍需旧主密码才能解密。');
    });
  }

  function submitImport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (phase !== 'ready') return;
    const form = event.currentTarget;
    const file = new FormData(form).get('otp-file');
    void perform(async ticket => {
      if (!(file instanceof File) || !file.size || !file.name.toLowerCase().endsWith('.txt')) throw new Error('请选择有效的 .txt 密钥文本文件。');
      const text = await readTextFile(file, '密钥文本文件');
      if (!valid(ticket)) return;
      const result = mergeImportedAccounts(accounts, parseOtpText(text));
      if (legacy && !window.confirm(`已验证 ${result.accounts.length} 个密钥。\n\n确定以这些密钥替换旧版加密保险库？这不会解密或合并旧密钥。原加密记录会在同一保存事务中先归档保留；建议先下载原加密备份。新密钥将以明文保存在本地。`)) return;
      if (!valid(ticket) || !await persist(result.accounts, ticket)) return;
      form.reset();
      setPanel(null);
      setView('accounts');
      window.history.replaceState(null, '', window.location.pathname);
      setScope('all');
      setNotice(`导入完成：新增 ${result.added} 个密钥，跳过 ${result.skipped} 个重复密钥。`);
      requestAnimationFrame(() => settingsButton.current?.focus());
    });
  }

  function submitRestore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (phase !== 'ready' && phase !== 'error') return;
    const form = event.currentTarget;
    const file = new FormData(form).get('backup');
    const recovering = phase === 'error';
    void perform(async ticket => {
      if (!(file instanceof File) || !file.size) throw new Error('请选择有效的 Auri 备份文件。');
      const text = await readTextFile(file, '备份文件');
      if (!valid(ticket)) return;
      const restored = parseBackup(text);
      const warning = recovering
        ? '确定替换损坏的本地保险库记录？此操作不可撤销。仅当记录仍然损坏时才会写入，不会覆盖其他窗口已修复的数据。'
        : legacy
        ? '确定替换旧版加密保险库？这不会解密或合并旧密钥。原加密记录会在同一保存事务中先归档保留；建议先下载原加密备份。'
        : '确定替换全部当前密钥？现有密钥将被覆盖，而非合并，无法撤销。建议先取消并导出当前备份。';
      if (!window.confirm(`备份已验证，包含 ${restored.length} 个密钥。\n\n${warning}\n\n恢复后的密钥将以明文保存在本地。`) || !valid(ticket)) return;
      if (!await persist(restored, ticket, recovering)) return;
      form.reset();
      setPanel(null);
      setView('accounts');
      window.history.replaceState(null, '', window.location.pathname);
      setScope('all');
      setNow(Date.now());
      setNotice('备份已恢复并保存。');
      requestAnimationFrame(() => settingsButton.current?.focus());
    });
  }

  function closePanel() {
    if (panel) setPanel(null);
    else setView('accounts');
    window.history.replaceState(null, '', window.location.pathname);
    requestAnimationFrame(() => settingsButton.current?.focus());
  }

  const filtering = !!site.host && preferences.autoFilter && scope === 'site';
  const filtered = useMemo(() => {
    if (!filtering) return accounts;
    const matched = accounts.filter(account => matchesAccountDomain(site.host!, account));
    return matched.length ? matched : accounts;
  }, [stored, site.host, filtering]);
  const headerActionLabel = view === 'settings' ? panel ? '返回设置' : '返回密钥' : '设置';

  return (
    <div className="app-shell" data-compact={preferences.compact}>
      <header className="brand-header">
        <img className="brand-mark" src="/brand.svg" width="40" height="40" alt="Auri" />
        {view === 'settings' && <h2 id="settings-heading">设置</h2>}
        <button ref={settingsButton} type="button" className="settings-button" aria-label={headerActionLabel} title={headerActionLabel} disabled={busy} onClick={view === 'settings' ? closePanel : openSettings}><svg viewBox="0 0 24 24" fill="none" aria-hidden="true">{view === 'settings' ? <path d="m14 6-6 6 6 6M8 12h12" /> : <><path d="m10 3-.6 2.3-2 .9L5.2 5.5l-2 3.5 1.7 1.7v2.6L3.2 15l2 3.5 2.2-.7 2 .9L10 21h4l.6-2.3 2-.9 2.2.7 2-3.5-1.7-1.7v-2.6L20.8 9l-2-3.5-2.2.7-2-.9L14 3Z" /><circle cx="12" cy="12" r="3" /></>}</svg></button>
      </header>
      <main>
        <div className="feedback" aria-live="polite" aria-atomic="true">{notice && <p className="status-message">{notice}</p>}</div>
        {error && <div role="alert" className="error-message"><strong>操作未完成</strong><p>{error}</p></div>}
        {view === 'settings' ? <Settings preferences={preferences} busy={busy} onPreferencesChange={savePreferences} initialSection={panel === 'import' || panel === 'restore' ? '导入与备份' : '密钥管理'} onSectionChange={() => { setPanel(null); window.history.replaceState(null, '', `${window.location.pathname}?settings=1`); }} managementAction={
          usable && panel !== 'add' ? <button ref={addButton} type="button" className="text-button" disabled={busy} onClick={() => setPanel('add')}>添加密钥</button> : null
        } management={
          usable ? panel === 'add' ? <AddAccountForm busy={busy} onSubmit={submitAccount} onScan={startQrScan} /> : <section className="key-manager" aria-label="本地密钥管理">
            {selected ? <>
              <label htmlFor="selected-key">选择密钥</label>
              <select id="selected-key" value={selected.id} disabled={busy} onChange={event => setSelectedId(event.target.value)}>{accounts.map(account => <option key={account.id} value={account.id}>{account.issuer}{account.label ? ` · ${account.label}` : ''}</option>)}</select>
              <DomainRulesForm key={selected.id} account={selected} busy={busy} onSubmit={submitDomains} />
              <section className="key-delete" aria-labelledby="delete-key-heading">
                <h4 id="delete-key-heading">删除所选密钥</h4>
                <p className="hint" id="delete-key-warning">仅从 Auri 移除「{selected.issuer}{selected.label ? ` · ${selected.label}` : ''}」的本地记录，不会关闭网站的两步验证。请先确认你仍能通过其他方式登录。</p>
                <button type="button" className="danger-button" disabled={busy} aria-describedby="delete-key-warning" onClick={() => removeAccount(selected)}>删除此密钥</button>
              </section>
            </> : <p className="hint">没有本地密钥，可在此添加，或从“导入与备份”导入。</p>}
          </section> : <p className="hint">本地记录暂不能管理。请在“导入与备份”中恢复或导入密钥；现有记录不会被自动清空。</p>
        }>
          {legacy && <section className="panel" aria-labelledby="legacy-heading"><h2 id="legacy-heading">发现旧版加密保险库</h2><p className="hint">旧密钥不会被自动清空。可下载原加密备份，或重新导入原始密钥文件；确认替换后，旧记录会在本地归档保留。</p><button type="button" className="text-button" disabled={busy} onClick={exportLegacy}>下载原加密备份</button></section>}
          {panel === 'import' ? <ImportForm busy={busy} onSubmit={submitImport} /> : panel === 'restore' ? <RestoreForm busy={busy} onSubmit={submitRestore} /> : <section className="settings-data-tools" aria-label="导入与备份工具">
            <h3>导入密钥</h3><p className="hint">从 .txt 文件合并密钥，不会覆盖已有密钥。</p>
            <a className="text-button" href="popup.html?import=1" target="_blank" rel="noopener" aria-disabled={busy || phase !== 'ready'} onClick={event => { if (busyRef.current || phase !== 'ready') event.preventDefault(); }}>导入密钥</a>
            <h3>本地备份</h3><p className="hint">备份包含明文密钥与网站规则。恢复会替换全部密钥，而不是合并。</p>
            <div className="backup-actions"><button type="button" className="text-button" disabled={busy || !usable} onClick={exportBackup}>导出备份</button><a className="text-button" href="popup.html?restore=1" target="_blank" rel="noopener" aria-disabled={busy || phase === 'loading'} onClick={event => { if (busyRef.current || phase === 'loading') event.preventDefault(); }}>恢复备份</a></div>
          </section>}
        </Settings> : <>
          {phase === 'loading' && <section className="loading-state" role="status"><div className="loading-ring" aria-hidden="true" /><h2>正在读取本地密钥</h2><p className="muted">密钥仅保存在本地。</p></section>}
          {phase === 'error' && <section className="panel"><h2>暂时无法打开本地存储</h2><p className="muted">这不代表密钥为空。可重新读取，或通过顶部设置从独立备份恢复。</p><button type="button" className="primary full" disabled={busy} onClick={() => void load()}>重新读取</button></section>}
          {phase === 'ready' && legacy && <section className="panel"><h2>发现旧版加密保险库</h2><p className="muted">旧数据已保留。请通过顶部设置下载原备份，再重新导入密钥。</p></section>}
          {usable && <>
            {!accounts.length ? <section className="empty-state"><h3>还没有本地密钥</h3><p>在顶部设置中添加或导入密钥。</p></section> : <ul className="account-list" aria-label="验证密钥">{filtered.map(account => <AccountCard key={account.id} account={account} now={now} busy={busy} onFill={fillAccount} />)}</ul>}
          </>}
        </>}
      </main>
      <footer className="security-footer"><span aria-hidden="true">◇</span><p>仅本地存储 · 离线生成验证码 · 明文密钥请妥善保管</p></footer>
    </div>
  );
}
