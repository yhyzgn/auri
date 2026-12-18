import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { t } from '../../lib/i18n';
import { browser } from 'wxt/browser';
import { createAccount, generateTotp } from '../../lib/otp';
import { mergeImportedAccounts, parseImportFile, serializeOtpText } from '../../lib/import';
import { readVault, recoverVault, writeVault } from '../../lib/storage';
import { migrateTarget } from '../../lib/remote-target';
import { requestSync, statusKey, type SyncStatus } from '../../lib/sync-client';
import { parseBackup, serializeBackup } from '../../lib/vault';
import type { Account, Algorithm, VaultRecord } from '../../lib/types';
import { matchesAccountDomain, parseDomainRules } from '../../lib/domains';
import { fillOtpInput } from '../../lib/fill';
import { DEFAULT_PREFERENCES, readPreferences, type Preferences } from '../../lib/preferences';
import { Settings } from './Settings';
import { ConfirmationDialog } from './ConfirmationDialog';
import { AccountCard } from './AccountCard';
import { RemoteBackup } from './RemoteBackup';
import { AddAccountForm, EditAccountForm, ImportForm, RestoreForm } from './VaultForms';

const MAX_FILE_BYTES = 1024 * 1024;

function keyCount(count: number) {
  return `${count} ${count === 1 ? 'key' : 'keys'}`;
}

function keyName(account: Account) {
  return `${account.issuer}${account.label ? ` · ${account.label}` : ''}`;
}

function downloadFile(text: string, prefix: string, format: 'json' | 'txt') {
  const type = format === 'json' ? 'application/json' : 'text/plain;charset=utf-8';
  const url = URL.createObjectURL(new Blob([text], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${prefix}-${new Date().toISOString().replace(/[:.]/g, '-')}.${format}`;
  document.body.append(anchor);
  try { anchor.click(); }
  finally {
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

async function readTextFile(file: File, label: string) {
  if (file.size > MAX_FILE_BYTES) throw new Error(t(`${label}不能超过 1 MiB。`, `${label} must be 1 MiB or smaller.`));
  const bytes = await file.arrayBuffer();
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { throw new Error(t(`${label}必须使用 UTF-8 编码。`, `${label} must use UTF-8 encoding.`)); }
}

function AccountList({ accounts, busy, onFill }: { accounts: Account[]; busy: boolean; onFill: (account: Account) => void }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <ul className="account-list" aria-label={t('验证密钥', 'Keys')}>
      {accounts.map(account => <AccountCard key={account.id} account={account} now={now} busy={busy} onFill={onFill} />)}
    </ul>
  );
}

function accountFields(data: FormData) {
  const issuer = String(data.get('issuer') ?? '').trim();
  if (!issuer) throw new Error(t('请填写密钥名称。', 'Enter a key name.'));
  return { issuer, label: String(data.get('label') ?? '').trim(), domains: parseDomainRules(String(data.get('domains') ?? '')) };
}

const transferPanels = ['import', 'restore', 'remote'] as const;
type Panel = 'add' | typeof transferPanels[number] | null;

function TransferLink({ panel, label, hint, disabled }: {
  panel: typeof transferPanels[number]; label: string; hint: string; disabled: boolean;
}) {
  return (
    <div className={`transfer-row${panel === 'restore' ? ' replace-row' : ''}`}>
      <h3><a href={`popup.html?${panel}=1`} target="_blank" rel="noopener" aria-disabled={disabled}
        aria-describedby={`${panel}-description`} onClick={event => { if (disabled) event.preventDefault(); }}>{label}</a></h3>
      <p className="hint" id={`${panel}-description`}>{hint}</p>
    </div>
  );
}

export default function App() {
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading');
  const [stored, setStored] = useState<VaultRecord | null>(null);
  const storedRef = useRef<VaultRecord | null>(null);
  const [busy, setBusy] = useState(true);
  const busyRef = useRef(false);
  const alive = useRef(true);
  const epoch = useRef(0);
  const [panel, setPanel] = useState<Panel>(() => {
    const params = new URLSearchParams(window.location.search);
    return transferPanels.find(key => params.get(key) === '1') ?? null;
  });
  const [view, setView] = useState<'accounts' | 'settings'>(() =>
    panel || new URLSearchParams(window.location.search).get('settings') === '1' ? 'settings' : 'accounts');
  const [preferences, setPreferences] = useState<Preferences>(DEFAULT_PREFERENCES);
  const [sync, setSync] = useState<SyncStatus>();
  const [syncPending, setSyncPending] = useState(false);
  const [syncUnavailable, setSyncUnavailable] = useState(false);
  const applied = useRef<string | undefined>(undefined);
  const [site, setSite] = useState<{ host: string | null; tabId: number | null }>({ host: null, tabId: null });
  const [scope, setScope] = useState<'site' | 'all'>('site');
  const [selectedId, setSelectedId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmation, setConfirmation] = useState<{ title: string; message: string } | null>(null);
  const confirmationResult = useRef<((accepted: boolean) => void) | null>(null);
  const actionTrigger = useRef<Element | null>(null);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const feedback = useRef<HTMLDivElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const legacy = stored && !('format' in stored) ? stored : null;
  const accounts = stored && 'accounts' in stored ? stored.accounts : [];
  const selected = accounts.find(account => account.id === selectedId) ?? accounts[0] ?? null;
  const selectedName = selected ? keyName(selected) : '';
  const usable = phase === 'ready' && !legacy;

  function confirm(title: string, message: string) {
    return new Promise<boolean>(resolve => {
      confirmationResult.current = resolve;
      setConfirmation({ title, message });
    });
  }

  function finishConfirmation(accepted: boolean) {
    const resolve = confirmationResult.current;
    confirmationResult.current = null;
    setConfirmation(null);
    resolve?.(accepted);
  }

  function valid(ticket: number) {
    return alive.current && epoch.current === ticket;
  }

  async function perform<T>(action: (ticket: number) => Promise<T>) {
    if (busyRef.current || !valid(epoch.current)) return;
    const ticket = epoch.current;
    actionTrigger.current = document.activeElement;
    busyRef.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try { return await action(ticket); }
    catch (cause) {
      if (valid(ticket)) setError(cause instanceof Error ? cause.message : t('操作未完成，请重试。', 'Could not complete the action. Try again.'));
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
      setError(cause instanceof Error ? cause.message : t('无法读取本地保险库。', 'Could not read the local vault.'));
    } finally {
      busyRef.current = false;
      if (alive.current) setBusy(false);
    }
  }

  useEffect(() => {
    alive.current = true;
    void load();
    void migrateTarget();
    const update = (changes: Record<string, { newValue?: unknown }>, area: string) => {
      if (area === 'local' && changes[statusKey]) setSync(changes[statusKey].newValue as SyncStatus);
    };
    browser.storage.onChanged.addListener(update);
    void readPreferences().then(async value => {
      if (!alive.current) return;
      setPreferences(value);
      const result = await requestSync('open');
      if (alive.current) {
        setSync(result);
        setSyncUnavailable(!result);
      }
    }, cause => setError(cause instanceof Error ? cause.message : t('无法读取偏好设置。', 'Could not read preferences.')));
    return () => {
      browser.storage.onChanged.removeListener(update);
      alive.current = false;
      confirmationResult.current?.(false);
      confirmationResult.current = null;
      epoch.current += 1;
      storedRef.current = null;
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

  useEffect(() => {
    if (busy || !sync?.revision || sync.revision === applied.current) return;
    let closed = false;
    const revision = sync.revision;
    void Promise.all([readPreferences(), readVault()]).then(([prefs, value]) => {
      if (closed || busyRef.current) return;
      setPreferences(prefs);
      // Preserve edits and the revision the user saw before a restore or upload.
      if (panel || view === 'settings') return;
      applied.current = revision;
      storedRef.current = value;
      setStored(value);
    }, () => { if (!closed) setError(t('无法读取同步更新，请重新打开 Auri。', 'Could not read sync updates. Reopen Auri.')); });
    return () => { closed = true; };
  }, [sync?.revision, view, busy, panel]);

  async function changeSync(enable: boolean) {
    if (syncPending) return;
    setSyncPending(true);
    const result = await requestSync(enable ? 'enable' : 'disable');
    if (result) setSync(result);
    setSyncUnavailable(!result);
    setSyncPending(false);
  }

  useEffect(() => {
    if (error || notice) feedback.current?.scrollIntoView({ block: 'nearest' });
  }, [error, notice]);

  function savePreferences(next: Preferences) {
    void perform(async () => {
      setPreferences(next);
      const saved = await browser.runtime.sendMessage({ sync: 'preferences', preferences: next }).catch(() => false);
      if (!saved) {
        setPreferences(preferences);
        throw new Error(t('偏好设置未能保存，请重新打开 Auri 后重试。', 'Could not save preferences. Reopen Auri and try again.'));
      }
      setNotice(t('偏好设置已保存。', 'Preferences saved.'));
    });
  }

  function clearFeedback() {
    setNotice('');
    if (phase !== 'error') setError('');
  }

  function openSettings() {
    clearFeedback();
    setView('settings');
  }

  async function persist(next: Account[], ticket: number, recovering = false) {
    let result;
    try {
      result = recovering
        ? await recoverVault(next)
        : await writeVault(next, storedRef.current?.revision ?? null);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : t('本地保存失败。', 'Could not save locally.');
      throw new Error(t(`${message} 未确认保存，请关闭并重新打开 Auri 后检查。`, `${message} Save unconfirmed. Close and reopen Auri to check.`));
    }
    void requestSync('changed');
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
        throw new Error(t('请先打开包含二维码的网页，再点击工具栏中的 Auri 进行框选。浏览器内部页和扩展页面不支持扫描。', 'Open the webpage with the QR code, then click Auri in the toolbar to select it. Scanning is unavailable on internal browser pages and extension pages.'));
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
        ...accountFields(data), secret: String(data.get('secret') ?? ''),
        algorithm: String(data.get('algorithm')) as Algorithm,
        digits: Number(data.get('digits')) as 6 | 8, period: Number(data.get('period')),
      });
      if (!await persist([...accounts, account], ticket)) return;
      form.reset();
      setPanel(null);
      setSelectedId(account.id);
      setScope('all');
      setNotice(t('密钥已保存。', 'Key saved.'));
      requestAnimationFrame(() => addButton.current?.focus());
    });
  }

  function removeAccount(account: Account) {
    if (!usable || busyRef.current) return;
    const name = keyName(account);
    void perform(async ticket => {
      if (!await confirm(t('删除密钥？', 'Delete key?'), t(`删除「${name}」？\n此操作会移除本地验证密钥，无法撤销。开启同步时也会从其他设备删除。请先确认你仍能登录此服务。`, `Delete “${name}”?\nThis permanently removes the local key. If sync is on, it also removes the key from your other devices. Check that you can still sign in to this service first.`)) || !valid(ticket)) return;
      if (!await persist(accounts.filter(item => item.id !== account.id), ticket)) return;
      setSelectedId('');
      setNotice(t('密钥已删除并保存。', 'Key deleted.'));
      requestAnimationFrame(() => addButton.current?.focus());
    });
  }

  function submitChanges(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!usable || !selected) return;
    const data = new FormData(event.currentTarget);
    void perform(async ticket => {
      const updated = { ...selected, ...accountFields(data) };
      if (!await persist(accounts.map(account => account.id === selected.id ? updated : account), ticket)) return;
      setNotice(t('修改已保存。', 'Changes saved.'));
      requestAnimationFrame(() => document.getElementById('selected-key')?.focus());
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
      if (!code) throw new Error(t('验证码刚刚更新，请再次点击填充。', 'The code just changed. Click again to fill it.'));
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
        catch { throw new Error(t('当前页面没有可自动填充的输入框，且无法写入剪贴板。', 'No suitable input field on this page. Could not copy the code to the clipboard.')); }
      }
    });
  }

  function exportBackup(format: 'json' | 'txt') {
    if (!usable) return;
    void perform(async ticket => {
      if (!await confirm(t('导出密钥？', 'Export keys?'), t(`确定导出 ${format.toUpperCase()}？文件含明文密钥，任何拿到文件的人都能生成验证码。请妥善保管，不要分享。`, `Export ${format.toUpperCase()}? Anyone with this file can use its plaintext keys to generate codes. Keep it safe and do not share it.`))) {
        if (valid(ticket)) setNotice(t('已取消导出。', 'Export canceled.'));
        return;
      }
      if (!valid(ticket)) return;
      const json = format === 'json';
      downloadFile(json ? serializeBackup(accounts) : serializeOtpText(accounts), json ? 'auri-backup' : 'auri-authenticator', format);
      setNotice(t(`已请求下载 ${format.toUpperCase()}，请在下载记录中确认。文件含明文密钥，请妥善保管。`, `${format.toUpperCase()} download requested. Check your downloads. The file contains plaintext keys. Keep it safe.`));
    });
  }

  function exportLegacy() {
    if (!legacy || phase !== 'ready') return;
    void perform(async () => {
      downloadFile(JSON.stringify(legacy.envelope), 'auri-legacy-encrypted-backup', 'json');
      setNotice(t('已请求下载原加密备份，请在浏览器下载记录中确认。此文件仍需旧主密码才能解密。', 'Original encrypted backup requested. Check your browser downloads. You still need the old master passphrase to decrypt it.'));
    });
  }

  function finishTransfer(message: string) {
    setPanel(null);
    setView('accounts');
    window.history.replaceState(null, '', window.location.pathname);
    setScope('all');
    setSelectedId('');
    setNotice(message);
    requestAnimationFrame(() => settingsButton.current?.focus());
  }

  function submitImport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (phase !== 'ready') return;
    const file = new FormData(event.currentTarget).get('otp-file');
    void perform(async ticket => {
      if (!(file instanceof File) || !file.size || !/\.(txt|json)$/i.test(file.name)) throw new Error(t('请选择有效的 .json 或 .txt 密钥文件。', 'Choose a valid .json or .txt key file.'));
      const text = await readTextFile(file, t('密钥文件', 'The key file'));
      if (!valid(ticket)) return;
      const imported = parseImportFile(text);
      if (!imported.length) throw new Error(t('文件中没有可导入的密钥。', 'No keys to import in this file.'));
      const result = mergeImportedAccounts(accounts, imported);
      if (legacy && !await confirm(t('替换旧版密钥？', 'Replace legacy keys?'), t(`已验证 ${result.accounts.length} 个密钥。\n\n确定以这些密钥替换旧版加密保险库？这不会解密或合并旧密钥。原加密记录会在同一保存事务中先归档保留；建议先下载原加密备份。新密钥将在本地加密保存。`, `Verified ${keyCount(result.accounts.length)}.\n\nReplace the legacy encrypted vault with these keys? Auri will archive the original encrypted record locally before saving, without decrypting or merging the old keys. Download the original encrypted backup first. Auri will encrypt and save the new keys locally.`))) return;
      if (!valid(ticket)) return;
      if (!await persist(result.accounts, ticket)) return;
      finishTransfer(t(`导入完成：新增 ${result.added} 个密钥，跳过 ${result.skipped} 个重复密钥。`, `Import complete. Added ${keyCount(result.added)} and skipped ${result.skipped} ${result.skipped === 1 ? 'duplicate' : 'duplicates'}.`));
    });
  }

  async function replaceAccounts(restored: Account[], ticket: number) {
    if (!valid(ticket)) return;
    const recovering = phase === 'error';
    const warning = recovering
      ? t('确定替换损坏的本地保险库记录？此操作不可撤销。仅当记录仍然损坏时才会写入，不会覆盖其他窗口已修复的数据。', 'Replace the damaged local vault? This cannot be undone. Auri will only replace it if it is still damaged, preserving any repairs made in another window.')
      : legacy
      ? t('确定替换旧版加密保险库？这不会解密或合并旧密钥。原加密记录会在同一保存事务中先归档保留；建议先下载原加密备份。', 'Replace the legacy encrypted vault? Auri will archive the original encrypted record locally before saving, without decrypting or merging the old keys. Download the original encrypted backup first.')
      : t(`确定替换全部 ${accounts.length} 个本地密钥？现有密钥将被覆盖，无法撤销。建议先取消并导出当前备份。`, `Replace ${accounts.length === 1 ? 'the local key' : `all ${accounts.length} local keys`}? This overwrites your keys and cannot be undone. Consider canceling to export a backup first.`);
    if (!await confirm(t('恢复备份？', 'Restore backup?'), t(`备份已验证，包含 ${restored.length} 个密钥。\n\n${warning}\n\n恢复后的密钥将在本地加密保存。开启浏览器同步时，更改也会同步到其他设备。`, `Backup verified: ${keyCount(restored.length)}.\n\n${warning}\n\nAuri will encrypt and save the restored keys locally. If browser sync is on, these changes will sync to your other devices.`))) {
      if (valid(ticket)) setNotice(t('已取消恢复，本地密钥未更改。', 'Restore canceled. Local keys unchanged.'));
      return;
    }
    if (!valid(ticket) || !await persist(restored, ticket, recovering)) return false;
    finishTransfer(t('备份已恢复并保存。', 'Backup restored and saved.'));
    return true;
  }

  function submitRestore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (phase === 'loading') return;
    const file = new FormData(event.currentTarget).get('backup');
    void perform(async ticket => {
      if (!(file instanceof File) || !file.size) throw new Error(t('请选择有效的 Auri 备份文件。', 'Choose a valid Auri backup file.'));
      const text = await readTextFile(file, t('备份文件', 'The backup file'));
      await replaceAccounts(parseBackup(text), ticket);
    });
  }

  function closePanel() {
    if (busyRef.current) return;
    clearFeedback();
    if (panel) {
      epoch.current += 1;
      setPanel(null);
    } else setView('accounts');
    window.history.replaceState(null, '', window.location.pathname);
    requestAnimationFrame(() => settingsButton.current?.focus());
  }

  const panelEpoch = epoch.current;
  async function restoreRemote(restored: Account[]) {
    if (!valid(panelEpoch)) return false;
    return await perform(ticket => replaceAccounts(restored, ticket)) === true;
  }
  const filtering = !!site.host && preferences.autoFilter && scope === 'site';
  const filtered = useMemo(() => {
    if (!filtering) return accounts;
    const matched = accounts.filter(account => matchesAccountDomain(site.host!, account));
    return matched.length ? matched : accounts;
  }, [stored, site.host, filtering]);
  const headerActionLabel = view === 'settings' ? panel ? t('返回设置', 'Back to settings') : t('返回密钥', 'Back to keys') : t('设置', 'Settings');

  return (
    <div className="app-shell" data-compact={preferences.compact}>
      <header className="brand-header">
        <img className="brand-mark" src="/brand.svg" width="40" height="40" alt="Auri" />
        {view === 'settings' && <h2 id="settings-heading">{t('设置', 'Settings')}</h2>}
        <button ref={settingsButton} type="button" className="settings-button" aria-label={headerActionLabel} title={headerActionLabel} disabled={busy} onClick={view === 'settings' ? closePanel : openSettings}><svg viewBox="0 0 24 24" fill="none" aria-hidden="true">{view === 'settings' ? <path d="m14 6-6 6 6 6M8 12h12" /> : <><path d="m10 3-.6 2.3-2 .9L5.2 5.5l-2 3.5 1.7 1.7v2.6L3.2 15l2 3.5 2.2-.7 2 .9L10 21h4l.6-2.3 2-.9 2.2.7 2-3.5-1.7-1.7v-2.6L20.8 9l-2-3.5-2.2.7-2-.9L14 3Z" /><circle cx="12" cy="12" r="3" /></>}</svg></button>
      </header>
      <main>
        <div ref={feedback} className="feedback">
          {notice && <p className="status-message" role="status">{notice}</p>}
          {error && <div role="alert" className="error-message"><strong>{t('操作未完成', 'Action failed')}</strong><p>{error}</p></div>}
        </div>
        {view === 'settings' ? <Settings preferences={preferences} busy={busy} onPreferencesChange={savePreferences}
          sync={sync} syncPending={syncPending} syncUnavailable={syncUnavailable} onSyncChange={changeSync}
          initialSection={panel && panel !== 'add' ? '导入与备份' : new URLSearchParams(window.location.search).get('section') === 'preferences' ? '偏好设置' : '密钥管理'} inTask={!!panel}
          onSectionChange={() => { clearFeedback(); window.history.replaceState(null, '', `${window.location.pathname}?settings=1`); }}
          managementAction={usable && <button ref={addButton} type="button" className="text-button" disabled={busy} onClick={() => { clearFeedback(); setPanel('add'); }}>{t('添加密钥', 'Add key')}</button>}
          management={usable ? panel === 'add' ? <AddAccountForm busy={busy} onSubmit={submitAccount} onScan={startQrScan} /> : (
            <section className="key-manager" aria-label={t('本地密钥管理', 'Manage local keys')}>
              {selected ? <>
                <label htmlFor="selected-key">{t('选择密钥', 'Select key')}</label>
                <select id="selected-key" value={selected.id} disabled={busy} onChange={event => { clearFeedback(); setSelectedId(event.target.value); }}>
                  {accounts.map(account => <option key={account.id} value={account.id}>{account.issuer}{account.label ? ` · ${account.label}` : ''}</option>)}
                </select>
                <EditAccountForm key={`${stored?.revision}:${selected.id}`} account={selected} busy={busy} onSubmit={submitChanges} />
                <section className="key-delete" aria-label={t('删除所选密钥', 'Delete selected key')}>
                  <p className="hint" id="delete-key-warning">{t(`仅从 Auri 移除「${selectedName}」，网站两步验证仍会启用。`, `This removes “${selectedName}” from Auri only. Two-step verification stays on for the site.`)}</p>
                  <button type="button" className="text-button danger-button" disabled={busy} aria-describedby="delete-key-warning" onClick={() => removeAccount(selected)}>{t('删除此密钥', 'Delete this key')}</button>
                </section>
              </> : <p className="hint">{t('用“添加密钥”扫码或手动填写。已有文件？在“导入与备份”中导入。', 'Choose “Add key” to scan a QR code or enter a key manually. To import a file, open “Import & backup”.')}</p>}
            </section>
          ) : <p className="hint">{t('本地记录暂不能管理。请在“导入与备份”中恢复密钥，现有记录不会被自动清空。', 'Local keys are unavailable. Restore your keys in “Import & backup”. Auri will keep the existing records until you confirm.')}</p>}>
          {legacy && <section className="notice" aria-labelledby="legacy-heading"><h3 id="legacy-heading">{t('发现旧版加密保险库', 'Legacy encrypted vault found')}</h3><p>{t('建议先下载原加密备份。重新导入或恢复需确认替换，旧记录会在本地归档保留。', 'Download the original encrypted backup first. Importing or restoring requires confirmation and archives the old record locally.')}</p><button type="button" className="text-button" disabled={busy} onClick={exportLegacy}>{t('下载原加密备份', 'Download original encrypted backup')}</button></section>}
          {phase === 'loading' && <p role="status" className="hint">{t('正在读取本地密钥…', 'Loading local keys…')}</p>}
          {panel === 'import' && phase === 'ready' && <ImportForm busy={busy} legacy={!!legacy} onSubmit={submitImport} />}
          {panel === 'import' && phase === 'error' && <p className="hint">{t('暂时无法合并密钥。请返回设置，选择“恢复备份”。', 'Cannot merge keys right now. Go back to Settings and choose “Restore backup”.')}</p>}
          {panel === 'restore' && phase !== 'loading' && <RestoreForm busy={busy} onSubmit={submitRestore} />}
          {panel === 'remote' && phase !== 'loading' && <section className="task" aria-labelledby="remote-heading">
            <h2 id="remote-heading">{t('远程备份', 'Remote backup')}</h2>
            <RemoteBackup accounts={accounts} revision={stored?.revision ?? null} busy={busy}
              canBackup={usable && accounts.length > 0} onRestore={restoreRemote} />
          </section>}
          {!panel && <section className="settings-data-tools" aria-label={t('导入与备份工具', 'Import & backup tools')}>
            <TransferLink panel="import" label={t('导入密钥', 'Import keys')} disabled={busy || phase !== 'ready'}
              hint={legacy ? t('导入 Auri JSON 或 Authenticator TXT，确认后替换旧版加密保险库。', 'Import Auri JSON or Authenticator TXT. Confirm to replace the legacy encrypted vault.') : t('合并 Auri JSON 或 Authenticator TXT，跳过重复密钥。', 'Merge Auri JSON or Authenticator TXT and skip duplicates.')} />
            <div className="local-export">
              <h3>{t('导出到本机', 'Export to device')}</h3>
              <p className="hint" id="export-warning">{t('两种文件都含明文密钥，请勿分享。Auri JSON 保留全部信息，Authenticator TXT 不含网站规则。', 'Both files contain plaintext keys. Do not share them. Auri JSON keeps all details. Authenticator TXT omits site rules.')}</p>
              <div className="backup-actions">
                <button type="button" className="secondary" disabled={busy || !usable} onClick={() => exportBackup('json')} aria-describedby="export-warning">{t('导出 JSON', 'Export JSON')}</button>
                <button type="button" className="secondary" disabled={busy || !usable || !accounts.length} onClick={() => exportBackup('txt')} aria-describedby="export-warning">{t('导出 TXT', 'Export TXT')}</button>
              </div>
            </div>
            <TransferLink panel="remote" label={t('远程备份', 'Remote backup')} disabled={busy} hint={t('Google Drive、WebDAV 或 Git 仓库。手动加密备份与恢复，不自动同步。', 'Manually back up and restore encrypted files with Google Drive, WebDAV or Git. No automatic sync.')} />
            <TransferLink panel="restore" label={t('恢复备份', 'Restore backup')} disabled={busy} hint={t('用 Auri JSON 替换全部本地密钥，验证后需确认。', 'Replace all local keys with an Auri JSON backup. Confirm after verification.')} />
          </section>}
        </Settings> : <>
          {phase === 'loading' && <section className="empty-state" role="status"><h2>{t('正在读取本地密钥', 'Loading local keys')}</h2></section>}
          {phase === 'error' && <section className="empty-state"><h2>{t('暂时无法打开本地存储', 'Cannot open local storage')}</h2><p>{t('这不代表密钥为空。可重试或从设置中恢复备份。', 'Your keys may still be there. Try again or restore a backup in Settings.')}</p><button type="button" className="primary full" disabled={busy} onClick={() => void load()}>{t('重新读取', 'Try again')}</button></section>}
          {phase === 'ready' && legacy && <section className="empty-state"><h2>{t('发现旧版加密保险库', 'Legacy encrypted vault found')}</h2><p>{t('旧数据已保留。请在设置中下载原备份，再重新导入密钥。', 'Your old data is intact. Download the original backup in Settings, then import your keys again.')}</p></section>}
          {usable && (!accounts.length ? <section className="empty-state"><h2>{t('还没有本地密钥', 'No local keys yet')}</h2><p>{t('打开右上角设置，扫码添加或导入密钥。', 'Open Settings at the top right to scan a QR code or import keys.')}</p></section> : <AccountList accounts={filtered} busy={busy} onFill={fillAccount} />)}
        </>}
      </main>
      {view === 'accounts' && <footer className="security-footer">{t('离线生成验证码 · 无需主密码', 'Offline codes · No master passphrase')}</footer>}
      <ConfirmationDialog open={!!confirmation} title={confirmation?.title ?? ''} returnFocus={actionTrigger.current}
        onCancel={() => finishConfirmation(false)} onConfirm={() => finishConfirmation(true)}>
        <p>{confirmation?.message}</p>
      </ConfirmationDialog>
    </div>
  );
}
