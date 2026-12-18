import { useEffect, useId, useRef, type ReactNode } from 'react';
import { t } from '../../lib/i18n';
import './confirmation.css';

export function ConfirmationDialog({ open, title, children, onCancel, onConfirm, confirmLabel = t('确认', 'Confirm'), disabled = false, returnFocus }: {
  open: boolean;
  title: string;
  children: ReactNode;
  onCancel: () => void;
  onConfirm: () => void;
  confirmLabel?: string;
  disabled?: boolean;
  returnFocus?: Element | null;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const element = dialog.current!;
    const previousFocus = returnFocus ?? document.activeElement;
    element.showModal();
    cancel.current?.focus();
    return () => {
      element.close();
      // The action that opened the dialog may stay disabled until its promise settles.
      requestAnimationFrame(() => {
        if (document.activeElement === document.body && previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
      });
    };
  }, [open, returnFocus]);

  if (!open) return null;
  return (
    <dialog ref={dialog} className="confirmation-dialog" aria-labelledby={id + '-heading'} aria-describedby={id + '-copy'}
      onCancel={event => { event.preventDefault(); onCancel(); }}>
      <header><h2 id={id + '-heading'}>{title}</h2></header>
      <div id={id + '-copy'} className="confirmation-copy" tabIndex={0}>{children}</div>
      <footer>
        <button ref={cancel} type="button" className="secondary" onClick={onCancel}>{t('取消', 'Cancel')}</button>
        <button type="button" className="primary" disabled={disabled} onClick={onConfirm}>{confirmLabel}</button>
      </footer>
    </dialog>
  );
}
