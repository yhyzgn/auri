import { useEffect, useRef, useState } from 'react';
import { browser, type Browser } from 'wxt/browser';
import { language, t } from '../../lib/i18n';
import { selectQrRegion } from '../../lib/qr-selection';
import { decodeQrImage } from '../../lib/qr';
import { readVault, writeVault } from '../../lib/storage';
import { mergeImportedAccounts } from '../../lib/import';
import { readPreferences } from '../../lib/preferences';
import { requestSync } from '../../lib/sync-client';
import type { Account } from '../../lib/types';

export default function ScanPage() {
  const [candidate, setCandidate] = useState<Account | null>(null);
  const [busy, setBusy] = useState(true);
  const [status, setStatus] = useState(t('正在启动网页框选…', 'Starting QR code selection…'));
  const [error, setError] = useState('');
  const running = useRef(false);
  const started = useRef(false);
  const originalUrl = useRef<string | null>(null);
  const scannerId = useRef<number | null>(null);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    let theme = 'system';
    const applyTheme = () => { document.documentElement.dataset.theme = theme === 'system' ? (media.matches ? 'dark' : 'light') : theme; };
    void readPreferences().then(prefs => {
      theme = prefs.theme;
      applyTheme();
    }, () => setError(t('无法读取外观设置，请在设置中重新保存偏好。', 'Could not load appearance settings. Save your preferences again in Settings.')));
    media.addEventListener('change', applyTheme);
    if (!started.current) {
      started.current = true;
      void scan(false);
    }
    return () => media.removeEventListener('change', applyTheme);
  }, []);

  async function scan(retry: boolean) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setCandidate(null);
    setError('');
    setStatus(t('请回到网页框选二维码；按 Esc 可取消。', 'Return to the page and select the QR code. Press Esc to cancel.'));
    let removeListeners: (() => void) | undefined;
    let activateResult = true;
    try {
      const tabParameter = new URL(window.location.href).searchParams.get('tab');
      const tabId = Number(tabParameter);
      if (!tabParameter || !/^\d+$/.test(tabParameter) || !Number.isSafeInteger(tabId)) {
        throw new Error(t('缺少有效的网页标签页，请在目标网页点击工具栏中的 Auri 后重新开始。', 'No valid tab was specified. Go to the page and click Auri in the toolbar to start again.'));
      }
      const scanner = await browser.tabs.getCurrent();
      if (typeof scanner?.id !== 'number') throw new Error(t('无法确定扫码标签页，请从工具栏重新开始。', 'Could not identify the scanner tab. Start again from the toolbar.'));
      scannerId.current = scanner.id;
      let source = await browser.tabs.get(tabId);
      if (!source.url || !/^https?:\/\//.test(source.url) || source.windowId !== scanner.windowId || tabId === scanner.id) {
        throw new Error(t('无法访问目标网页。请在普通网页重新点击工具栏中的 Auri；浏览器内部页和扩展页面不支持扫描。', 'Auri can’t access this page. Click Auri in the toolbar on a regular web page. Browser and extension pages don’t support scanning.'));
      }
      if (originalUrl.current && source.url !== originalUrl.current) {
        throw new Error(t('目标网页已变化，请在新的网页重新点击工具栏中的 Auri。', 'The page has changed. Click Auri in the toolbar on the new page.'));
      }
      originalUrl.current = source.url;
      if (retry && !source.active) {
        const activated = await browser.tabs.update(tabId, { active: true });
        if (!activated) throw new Error(t('无法激活目标网页，请回到网页后重新开始。', 'Could not activate the tab. Return to the page and start again.'));
        source = activated;
      }
      if (!source.active) throw new Error(t('目标网页已不在前台，请回到网页后重新框选。', 'The tab is no longer active. Return to the page and select the QR code again.'));
      const sourceUrl = originalUrl.current;
      const windowId = source.windowId;
      let changed = false;
      const activated = (info: { tabId: number; windowId: number }) => {
        if (info.windowId === windowId && info.tabId !== tabId) changed = true;
      };
      const updated = (id: number, info: { status?: string; url?: string }) => {
        if (id === tabId && (info.status === 'loading' || info.url)) changed = true;
      };
      const removed = (id: number) => { if (id === tabId) changed = true; };
      const lease = crypto.randomUUID();
      let owner: Browser.runtime.Port | undefined;
      const ready = (message: unknown, sender: Browser.runtime.MessageSender, respond: (accepted: boolean) => void) => {
        if (message !== lease) return;
        if (sender.tab?.id !== tabId || !sender.documentId) { respond(false); return; }
        try {
          owner = browser.tabs.connect(tabId, { name: lease, documentId: sender.documentId });
          owner.onDisconnect.addListener(() => { void browser.runtime.lastError; });
          respond(true);
        } catch { respond(false); }
      };
      browser.runtime.onMessage.addListener(ready);
      browser.tabs.onActivated.addListener(activated);
      browser.tabs.onUpdated.addListener(updated);
      browser.tabs.onRemoved.addListener(removed);
      removeListeners = () => {
        browser.tabs.onActivated.removeListener(activated);
        browser.tabs.onUpdated.removeListener(updated);
        browser.tabs.onRemoved.removeListener(removed);
        browser.runtime.onMessage.removeListener(ready);
        owner?.disconnect();
      };
      const [selectionResult] = await browser.scripting.executeScript({
        target: { tabId, frameIds: [0] }, func: selectQrRegion, args: [lease, language],
      });
      const selection = selectionResult?.result;
      if (selection === 'superseded') {
        activateResult = false;
        setStatus(t('已由新的框选替代，未截图或保存密钥。', 'A new selection replaced this one. No screenshot was taken or key saved.'));
        return;
      }
      if (!selection) {
        setStatus(t('已取消框选，未截图或保存密钥。', 'Selection canceled. No screenshot was taken or key saved.'));
        return;
      }
      const documentId = selectionResult.documentId;
      if (!documentId) throw new Error(t('无法确认目标网页，请从工具栏重新开始。', 'Could not verify the page. Start again from the toolbar.'));
      const inspect = async () => {
        const tab = await browser.tabs.get(tabId);
        if (changed || !tab.active || tab.windowId !== windowId || tab.url !== sourceUrl) {
          throw new Error(t('目标网页或活动标签页已变化，未识别截图。请重新开始。', 'The page or active tab changed. The screenshot was not scanned. Start again.'));
        }
        const [snapshot] = await browser.scripting.executeScript({
          target: { tabId, documentIds: [documentId] },
          func: () => ({ url: location.href, width: innerWidth, height: innerHeight, x: scrollX, y: scrollY }),
        });
        const state = snapshot?.result;
        if (!state || changed || state.url !== sourceUrl || state.width !== selection.viewportWidth || state.height !== selection.viewportHeight || state.x !== selection.scrollX || state.y !== selection.scrollY) {
          throw new Error(t('网页、滚动位置或窗口尺寸已变化，请重新框选。', 'The page, scroll position, or window size changed. Select the QR code again.'));
        }
        return state;
      };
      setStatus(t('正在本地识别选区…', 'Scanning the selected area locally…'));
      await inspect();
      const screenshot = await browser.tabs.captureVisibleTab(windowId, { format: 'png' });
      await inspect();
      setCandidate(await decodeQrImage(screenshot, selection));
      setStatus(t('已识别二维码，请核对后确认保存。', 'QR code detected. Review the key before saving.'));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('无法完成网页扫码，请从工具栏重新开始。', 'Could not scan the page. Start again from the toolbar.'));
      setStatus(t('未保存任何密钥。', 'No keys were saved.'));
    } finally {
      removeListeners?.();
      if (activateResult && scannerId.current !== null) {
        try { await browser.tabs.update(scannerId.current, { active: true }); }
        catch { setError(previous => previous || t('无法切回扫码结果页，请手动打开此标签页查看结果。', 'Could not switch to the results tab. Open it manually to see the results.')); }
      }
      running.current = false;
      setBusy(false);
    }
  }

  async function save() {
    if (running.current || !candidate) return;
    running.current = true;
    setBusy(true);
    setError('');
    try {
      const stored = await readVault();
      if (stored && 'envelope' in stored) {
        throw new Error(t('发现旧版加密保险库。请先在设置中处理旧记录，不会自动覆盖旧密钥。', 'A legacy encrypted vault was found. Review the old records in Settings first. Existing keys won’t be overwritten automatically.'));
      }
      const merged = mergeImportedAccounts(stored?.accounts ?? [], [candidate]);
      if (merged.added) {
        await writeVault(merged.accounts, stored?.revision ?? null);
        void requestSync('changed');
        setStatus(t('密钥已保存。', 'Key saved.'));
      } else {
        setStatus(t('此密钥已存在，已跳过重复记录；未改写已有密钥。', 'This key already exists. The duplicate was skipped and existing keys were left unchanged.'));
      }
      setCandidate(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('保存失败，请重新尝试。', 'Could not save the key. Try again.'));
      setStatus(t('未保存二维码中的密钥。', 'The key from the QR code was not saved.'));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="app-shell scan-shell">
      <header className="brand-header">
        <img className="brand-mark" src="/brand.svg" width="40" height="40" alt="Auri" />
        <h1>{t('从网页框选二维码', 'Scan a QR code on a web page')}</h1>
        <a className="settings-button" aria-label={t('返回设置', 'Back to settings')} title={t('返回设置', 'Back to settings')} href="/popup.html?settings=1"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m14 6-6 6 6 6M8 12h12" /></svg></a>
      </header>
      <main aria-busy={busy}>
        <p className="scan-status" role="status" aria-live="polite">{status}</p>
        {error && <div className="error-message" role="alert"><strong>{t('操作未完成', 'Action incomplete')}</strong><p>{error}</p></div>}
        {candidate && <section className="scan-preview" aria-labelledby="preview-heading">
          <h2 id="preview-heading">{t('确认添加密钥', 'Confirm adding key')}</h2>
          <dl>
            <dt>{t('密钥名称', 'Key name')}</dt><dd>{candidate.issuer}</dd>
            <dt>{t('备注', 'Note')}</dt><dd>{candidate.label || t('未填写', 'Not provided')}</dd>
            <dt>{t('算法', 'Algorithm')}</dt><dd>{candidate.algorithm}</dd>
            <dt>{t('位数', 'Digits')}</dt><dd>{candidate.digits}{t(' 位', ' digits')}</dd>
            <dt>{t('周期', 'Period')}</dt><dd>{candidate.period}{t(' 秒', ' seconds')}</dd>
          </dl>
          <p className="hint">{t('请确认二维码来自可信服务。密钥将在本机加密保存。', 'Make sure the QR code comes from a trusted service. Auri will encrypt and store the key on this device.')}</p>
          <button className="primary full" type="button" disabled={busy} onClick={() => void save()}>{busy ? t('正在保存…', 'Saving…') : t('保存密钥', 'Save key')}</button>
        </section>}
        {!busy && <button className="secondary full" type="button" onClick={() => void scan(true)}>{t('重新框选二维码', 'Select QR code again')}</button>}
        <p className="hint">{t('框选后临时截取可见网页，仅本地识别选区。截图不保存、不上传。', 'After you select an area, Auri takes a temporary screenshot of the visible page and scans only the selection on this device. The screenshot is never saved or uploaded.')}</p>
      </main>
    </div>
  );
}
