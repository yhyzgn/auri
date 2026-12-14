import { useEffect, useMemo, useRef, useState } from 'react';
import { generateTotp } from '../../lib/otp';
import { accountIcon, countdown } from '../../lib/account-presentation';
import type { Account } from '../../lib/types';

export function AccountCard({ account, now, busy, onFill }: {
  account: Account; now: number; busy: boolean;
  onFill: (account: Account) => void;
}) {
  const slot = Math.floor(now / (account.period * 1000));
  const [result, setResult] = useState<{ slot: number; code: string; failed: boolean } | null>(null);
  const progress = useRef<SVGCircleElement>(null);
  const countdownElement = useRef<HTMLDivElement>(null);
  const animations = useRef<Animation[]>([]);
  const [failedIcon, setFailedIcon] = useState<string | null>(null);
  const icon = useMemo(() => accountIcon(account), [account]);
  const iconHint = !icon
    ? account.domains?.length
      ? '未请求网站图标：通配符、多域名或无效规则无法确定唯一网站。请在设置 → 密钥中查看。'
      : '未请求网站图标：名称未命中本地站点字典，且尚未配置网站域名。请在设置 → 密钥中查看；不会猜测任意网址。'
    : failedIcon === icon
      ? '网站图标加载失败，已显示首字母。网站可能未提供 /favicon.ico，或请求被网络、浏览器策略阻止；验证码不受影响。'
      : '网站图标仅供辨认，不代表网站身份已经验证。';
  const duration = account.period * 1000;
  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => {
      for (const animation of animations.current) animation.cancel();
      animations.current = [];
      if (!reducedMotion.matches && progress.current && countdownElement.current) {
        const timing = { duration, iterations: Infinity, easing: 'linear' };
        animations.current = [
          progress.current.animate([{ strokeDashoffset: 0 }, { strokeDashoffset: 100 }], timing),
          countdownElement.current.animate([
            { color: 'var(--teal)', offset: 0 },
            { color: 'var(--teal)', offset: .6 },
            { color: 'var(--countdown-warning)', offset: 2 / 3 },
            { color: 'var(--countdown-warning)', offset: .77 },
            { color: 'var(--error)', offset: 5 / 6 },
            { color: 'var(--error)', offset: 1 },
          ], timing),
        ];
        for (const animation of animations.current) animation.currentTime = Date.now() % duration;
      }
    };
    update();
    reducedMotion.addEventListener('change', update);
    return () => {
      reducedMotion.removeEventListener('change', update);
      for (const animation of animations.current) animation.cancel();
      animations.current = [];
    };
  }, [duration]);
  useEffect(() => {
    // Re-anchor to wall time after throttling or a system-clock change.
    const elapsed = Date.now() % duration;
    for (const animation of animations.current) {
      if (Math.abs(Number(animation.currentTime) % duration - elapsed) > 50) animation.currentTime = elapsed;
    }
  }, [now, duration]);
  useEffect(() => {
    let cancelled = false;
    void generateTotp(account, slot * account.period * 1000).then(
      code => { if (!cancelled) setResult({ slot, code, failed: false }); },
      () => { if (!cancelled) setResult({ slot, code: '', failed: true }); },
    );
    return () => { cancelled = true; };
  }, [account, slot]);
  const current = result?.slot === slot ? result : null;
  const { remaining, offset, tone } = countdown(now, account.period);
  const code = current?.code ?? '';
  const displayCode = code || '·'.repeat(account.digits);
  return (
    <li className="account-card">
      <div className="account-heading">
        <div className="account-avatar" aria-hidden="true" title={iconHint}>{icon && failedIcon !== icon ? <img src={icon} alt="" width="24" height="24" referrerPolicy="no-referrer" onError={() => setFailedIcon(icon)} /> : account.issuer.slice(0, 1).toLocaleUpperCase()}</div>
        <div className="account-identity"><h3 dir="auto">{account.issuer}</h3>{account.label && <p dir="auto">{account.label}</p>}</div>
      </div>
      <div className="code-row">
        <button type="button" className="code-button" disabled={busy || current?.failed} onClick={() => onFill(account)} aria-label={`填充 ${account.issuer}${account.label ? ` · ${account.label}` : ''} 的验证码`} aria-describedby={`code-${account.id}`} title={`${account.issuer}${account.label ? ` · ${account.label}` : ''}\n点击填充当前验证码，无法填充时复制\n${iconHint}`}>
          <span className="otp-code" aria-hidden="true">{current?.failed ? '生成失败' : displayCode}</span>
          <span id={`code-${account.id}`} className="sr-only">{current?.failed ? '验证码生成失败' : code ? `验证码 ${code}` : '正在生成验证码'}</span>
        </button>
        <div ref={countdownElement} className="countdown" data-tone={tone}>
          <svg viewBox="0 0 36 36" aria-hidden="true"><circle className="countdown-track" cx="18" cy="18" r="15" /><circle ref={progress} className="countdown-value" cx="18" cy="18" r="15" pathLength="100" strokeDasharray="100 100" style={{ strokeDashoffset: offset }} /></svg>
          <span aria-hidden="true">{remaining}</span><span className="sr-only">{remaining} 秒后更新</span>
        </div>
      </div>
      {current?.failed && <p className="card-error" role="alert">无法生成验证码，请检查密钥参数后重试。</p>}
    </li>
  );
}
