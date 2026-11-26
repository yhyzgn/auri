import { useEffect, useState } from 'react';
import { generateTotp } from '../../lib/otp';
import type { Account } from '../../lib/types';

export function AccountCard({ account, now, busy, onFill }: {
  account: Account; now: number; busy: boolean;
  onFill: (account: Account) => void;
}) {
  const slot = Math.floor(now / (account.period * 1000));
  const [result, setResult] = useState<{ slot: number; code: string; failed: boolean } | null>(null);
  useEffect(() => {
    let cancelled = false;
    void generateTotp(account, slot * account.period * 1000).then(
      code => { if (!cancelled) setResult({ slot, code, failed: false }); },
      () => { if (!cancelled) setResult({ slot, code: '', failed: true }); },
    );
    return () => { cancelled = true; };
  }, [account, slot]);
  const current = result?.slot === slot ? result : null;
  const remaining = account.period - Math.floor(now / 1000) % account.period;
  const code = current?.code ?? '';
  const displayCode = code || '······';
  return (
    <li className="account-card">
      <div className="account-heading">
        <div className="account-avatar" aria-hidden="true">{account.issuer.slice(0, 1).toLocaleUpperCase()}</div>
        <div className="account-identity"><h3>{account.issuer}</h3>{account.label && <p>{account.label}</p>}</div>
      </div>
      <div className="code-row">
        <button type="button" className="code-button" disabled={busy || current?.failed} onClick={() => onFill(account)} aria-label={`填充 ${account.issuer}${account.label ? ` · ${account.label}` : ''} 的验证码`} aria-describedby={`code-${account.id}`} title="点击填充当前验证码">
          <span className="otp-code" aria-hidden="true">{current?.failed ? '生成失败' : displayCode}</span>
          <span id={`code-${account.id}`} className="sr-only">{current?.failed ? '验证码生成失败' : code ? `验证码 ${code}` : '正在生成验证码'}</span>
        </button>
        <div className={`countdown${remaining <= 5 ? ' ending' : ''}`}>
          <svg viewBox="0 0 36 36" aria-hidden="true"><circle className="countdown-track" cx="18" cy="18" r="15" /><circle className="countdown-value" cx="18" cy="18" r="15" pathLength="100" strokeDasharray={`${remaining / account.period * 100} 100`} /></svg>
          <span aria-hidden="true">{remaining}</span><span className="sr-only">{remaining} 秒后更新</span>
        </div>
      </div>
      {current?.failed && <p className="card-error" role="alert">无法生成验证码，请检查密钥参数后重试。</p>}
    </li>
  );
}
