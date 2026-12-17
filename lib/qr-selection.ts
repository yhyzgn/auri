import type { browser, Browser } from 'wxt/browser';

export type QrSelection = {
  x: number;
  y: number;
  width: number;
  height: number;
  viewportWidth: number;
  viewportHeight: number;
  scrollX: number;
  scrollY: number;
};

// executeScript serializes this function: keep every runtime dependency inside it.
export async function selectQrRegion(lease: string, language: 'zh-CN' | 'en'): Promise<QrSelection | 'superseded' | null> {
  const scope = window as Window & { __auriQrSelectionCancel?: () => void };
  scope.__auriQrSelectionCancel?.();
  if (!document.documentElement || document.hidden || (window.visualViewport?.scale ?? 1) !== 1) return null;

  const { promise, resolve } = Promise.withResolvers<QrSelection | 'superseded' | null>();
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const scrollLeft = window.scrollX;
  const scrollTop = window.scrollY;
  const previousFocus = document.activeElement;
  const controller = new AbortController();
  const options = { capture: true, signal: controller.signal };
  const runtime = (globalThis as typeof globalThis & { chrome: { runtime: typeof browser.runtime } }).chrome.runtime;
  let owner: Browser.runtime.Port | undefined;
  const host = document.createElement('div');
  host.setAttribute('data-auri-qr-selection', '');
  for (const [property, value] of Object.entries({
    all: 'initial', position: 'fixed', inset: '0', display: 'block',
    'z-index': '2147483647', 'pointer-events': 'auto',
  })) host.style.setProperty(property, value, 'important');
  const shadow = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = `
    dialog { position:fixed; inset:0; box-sizing:border-box; width:100vw; height:100vh;
      max-width:none; max-height:none; margin:0; padding:0; border:0; overflow:hidden;
      background:transparent; color:#30253e; font:14px/1.5 system-ui,sans-serif;
      cursor:crosshair; touch-action:none; overscroll-behavior:none; color-scheme:light; }
    dialog::backdrop { background:transparent; }
    .tools { position:absolute; top:16px; left:50%; transform:translateX(-50%);
      box-sizing:border-box; width:max-content; max-width:calc(100% - 32px);
      padding:12px 16px; background:#fcf9ff; border:1px solid #725495; border-radius:8px;
      box-shadow:0 2px 12px #0004; pointer-events:none; }
    p { margin:0 0 4px; }
    button { padding:6px 16px; border:1px solid #725495; border-radius:4px;
      background:#fff; color:#30253e; font:inherit; cursor:pointer; pointer-events:auto; }
    button:focus-visible { outline:3px solid #8951a8; outline-offset:2px; }
    .cursor,.rectangle { position:absolute; box-sizing:border-box; pointer-events:none;
      border:2px solid #fff; outline:1px solid #000; }
    .cursor { width:12px; height:12px; transform:translate(-50%,-50%); border-radius:50%; }
    .rectangle { background:#72549514; }
  `;
  const dialog = document.createElement('dialog');
  const zh = language === 'zh-CN';
  dialog.lang = language;
  dialog.tabIndex = -1;
  dialog.setAttribute('aria-label', zh ? '框选网页二维码' : 'Select a QR code on this page');
  dialog.setAttribute('aria-modal', 'true');
  const tools = document.createElement('div');
  tools.className = 'tools';
  const instruction = document.createElement('p');
  instruction.id = 'instruction';
  instruction.textContent = zh ? '拖动框选二维码，松开后识别；Esc 取消' : 'Drag to scan a QR code. Esc cancels.';
  const help = document.createElement('p');
  help.id = 'help';
  help.textContent = zh ? '键盘：方向键移动，Shift 加速；Enter 开始或结束框选；Tab 切换取消按钮。' : 'Arrow keys move. Shift speeds up. Enter starts or ends selection. Tab focuses Cancel.';
  const status = document.createElement('p');
  status.id = 'status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.setAttribute('aria-atomic', 'true');
  const cancelButton = document.createElement('button');
  cancelButton.type = 'button';
  cancelButton.textContent = zh ? '取消' : 'Cancel';
  tools.append(instruction, help, status, cancelButton);
  const surface = document.createElement('div');
  surface.tabIndex = 0;
  surface.setAttribute('role', 'application');
  surface.setAttribute('aria-label', zh ? '二维码框选区域' : 'QR code selection area');
  surface.setAttribute('aria-describedby', 'instruction help status');
  surface.style.cssText = 'position:absolute;inset:0;outline:none';
  const cursor = document.createElement('div');
  cursor.className = 'cursor';
  cursor.setAttribute('aria-hidden', 'true');
  const rectangle = document.createElement('div');
  rectangle.className = 'rectangle';
  rectangle.hidden = true;
  rectangle.setAttribute('aria-hidden', 'true');
  surface.append(cursor, rectangle);
  dialog.append(surface, tools);
  shadow.append(style, dialog);

  let x = Math.floor(viewportWidth / 2);
  let y = Math.floor(viewportHeight / 2);
  let start: { x: number; y: number } | null = null;
  let pointerId: number | null = null;
  let enterPressed = false;
  let finishing = false;
  let done = false;
  let superseded = false;
  let idleTimer = 0;
  let commitTimer = 0;
  let paintTimer = 0;
  let leaseTimer = 0;
  let firstFrame = 0;
  let secondFrame = 0;
  const complete = (selection: QrSelection | null) => {
    if (done) return;
    done = true;
    controller.abort();
    window.clearTimeout(idleTimer);
    window.clearTimeout(commitTimer);
    window.clearTimeout(paintTimer);
    window.clearTimeout(leaseTimer);
    window.cancelAnimationFrame(firstFrame);
    window.cancelAnimationFrame(secondFrame);
    if (scope.__auriQrSelectionCancel === supersede) delete scope.__auriQrSelectionCancel;
    runtime.onConnect.removeListener(connected);
    owner?.disconnect();
    resolve(superseded ? 'superseded' : selection);
  };
  const finish = (selection: QrSelection | null) => {
    if (done || (finishing && selection)) return;
    finishing = true;
    if (dialog.open) dialog.close();
    host.remove();
    if (!selection) {
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
      complete(null);
      return;
    }
    // Two frames put a paint between removing the UI and captureVisibleTab.
    firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => complete(selection));
    });
    // Hidden/frozen documents may never paint; never return a capture rectangle then.
    paintTimer = window.setTimeout(() => complete(null), 500);
  };
  const cancel = () => finish(null);
  const supersede = () => { superseded = true; cancel(); };
  scope.__auriQrSelectionCancel = supersede;
  const connected = (port: Browser.runtime.Port) => {
    if (port.name !== lease) return;
    owner = port;
    window.clearTimeout(leaseTimer);
    port.onDisconnect.addListener(() => {
      void runtime.lastError;
      cancel();
    });
  };
  runtime.onConnect.addListener(connected);
  leaseTimer = window.setTimeout(cancel, 2000);
  void runtime.sendMessage(lease).then(accepted => { if (accepted !== true) cancel(); }, cancel);
  const touch = () => {
    window.clearTimeout(idleTimer);
    idleTimer = window.setTimeout(cancel, 120_000);
  };
  const block = (event: Event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  const draw = () => {
    cursor.style.left = `${x}px`;
    cursor.style.top = `${y}px`;
    rectangle.hidden = !start;
    if (start) {
      rectangle.style.left = `${Math.min(start.x, x)}px`;
      rectangle.style.top = `${Math.min(start.y, y)}px`;
      const width = Math.abs(x - start.x);
      const height = Math.abs(y - start.y);
      rectangle.style.width = `${width}px`;
      rectangle.style.height = `${height}px`;
      status.textContent = zh
        ? `框选 ${width} × ${height} 像素；Enter 结束。`
        : `Selection ${width} × ${height} pixels. Press Enter to finish.`;
    } else {
      status.textContent = zh
        ? `光标 ${x}, ${y}；Enter 开始框选。`
        : `Cursor at ${x}, ${y}. Press Enter to start selecting.`;
    }
  };
  const move = (nextX: number, nextY: number) => {
    x = Math.max(0, Math.min(viewportWidth, Math.round(nextX)));
    y = Math.max(0, Math.min(viewportHeight, Math.round(nextY)));
    draw();
  };
  const commit = () => {
    if (!start) return;
    const selection = {
      x: Math.min(start.x, x), y: Math.min(start.y, y),
      width: Math.abs(x - start.x), height: Math.abs(y - start.y),
      viewportWidth, viewportHeight, scrollX: scrollLeft, scrollY: scrollTop,
    };
    start = null;
    pointerId = null;
    if (selection.width < 8 || selection.height < 8) {
      draw();
      status.textContent = zh ? '框选区域太小，请重新框选（至少 8 × 8 像素）。' : 'Selection too small. Select an area of at least 8 × 8 pixels.';
      return;
    }
    // Keep the overlay through the pointerup's synthetic click so it cannot hit the page.
    commitTimer = window.setTimeout(() => finish(selection), 0);
  };
  const onPointer = (event: PointerEvent) => {
    if (finishing) return;
    block(event);
    touch();
    if (commitTimer || !event.isPrimary) return;
    const target = shadow.elementFromPoint(event.clientX, event.clientY);
    if (event.type === 'pointerdown') {
      if (event.button !== 0) return;
      if (target && cancelButton.contains(target)) {
        cancelButton.focus({ preventScroll: true });
        return;
      }
      surface.focus({ preventScroll: true });
      move(event.clientX, event.clientY);
      start = { x, y };
      pointerId = event.pointerId;
      draw();
      try { dialog.setPointerCapture(event.pointerId); }
      catch { cancel(); }
    } else if (pointerId === event.pointerId) {
      move(event.clientX, event.clientY);
      if (event.type === 'pointerup') commit();
      if (event.type === 'pointercancel') cancel();
    }
  };
  const onKey = (event: KeyboardEvent) => {
    if (finishing) return;
    block(event);
    touch();
    if (event.key === 'Escape') return cancel();
    if (commitTimer) return;
    if (event.type === 'keyup') {
      if (event.key === 'Enter' && enterPressed) {
        enterPressed = false;
        if (shadow.activeElement === cancelButton) return cancel();
        if (start) commit();
        else {
          start = { x, y };
          draw();
        }
      }
      return;
    }
    if (event.key === 'Tab') {
      (shadow.activeElement === cancelButton ? surface : cancelButton).focus({ preventScroll: true });
    } else if (event.key === 'Enter' && !event.repeat) {
      enterPressed = true;
    } else if (event.key === ' ' && shadow.activeElement === cancelButton) {
      cancel();
    } else if (event.key.startsWith('Arrow')) {
      surface.focus({ preventScroll: true });
      const step = event.shiftKey ? 10 : 1;
      move(x + (event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0),
        y + (event.key === 'ArrowDown' ? step : event.key === 'ArrowUp' ? -step : 0));
    }
  };
  const onClick = (event: MouseEvent) => {
    if (finishing) return;
    block(event);
    touch();
    const target = shadow.elementFromPoint(event.clientX, event.clientY);
    if ((target && cancelButton.contains(target)) || (!event.detail && shadow.activeElement === cancelButton)) cancel();
  };
  const onFocus = () => {
    if (!finishing && document.activeElement !== host) surface.focus({ preventScroll: true });
  };
  window.addEventListener('keydown', onKey, options);
  window.addEventListener('keyup', onKey, options);
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'] as const) {
    window.addEventListener(type, onPointer, { ...options, passive: false });
  }
  window.addEventListener('click', onClick, options);
  window.addEventListener('dblclick', block, options);
  window.addEventListener('contextmenu', block, options);
  window.addEventListener('wheel', block, { ...options, passive: false });
  window.addEventListener('focusin', onFocus, options);
  window.addEventListener('pagehide', cancel, options);
  window.addEventListener('beforeunload', cancel, options);
  window.addEventListener('popstate', cancel, options);
  window.addEventListener('hashchange', cancel, options);
  window.addEventListener('resize', cancel, options);
  window.addEventListener('scroll', cancel, options);
  window.visualViewport?.addEventListener('resize', cancel, options);
  window.visualViewport?.addEventListener('scroll', cancel, options);
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancel(); }, options);
  dialog.addEventListener('cancel', event => { block(event); cancel(); }, options);
  dialog.addEventListener('lostpointercapture', () => { if (pointerId !== null) cancel(); }, options);
  try {
    document.documentElement.append(host);
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.open = true;
    surface.focus({ preventScroll: true });
    draw();
    touch();
  } catch {
    cancel();
  }
  return promise;
}
