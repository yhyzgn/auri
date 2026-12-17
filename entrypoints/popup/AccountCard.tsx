import { useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../../lib/i18n';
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
      ? t('未请求网站图标：通配符、多域名或无效规则无法确定唯一网站。请在设置 → 密钥中查看。', 'No icon requested. Wildcards, multiple domains or invalid rules do not identify one site. Check Settings → Keys.')
      : t('未请求网站图标：名称未命中本地站点字典，且尚未配置网站域名。请在设置 → 密钥中查看；不会猜测任意网址。', 'No icon requested. The name is missing from the local site list and no domain is set. Check Settings → Keys. Auri never guesses URLs.')
    : failedIcon === icon
      ? t('网站图标加载失败，已显示首字母。网站可能未提供 /favicon.ico，或请求被网络、浏览器策略阻止；验证码不受影响。', 'Showing the initial because the icon failed to load. The site may lack /favicon.ico or your network or browser may have blocked it. Codes still work.')
      : t('网站图标仅供辨认，不代表网站身份已经验证。', 'Site icons help you recognize a site. They do not verify its identity.');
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
  const name = `${account.issuer}${account.label ? ` · ${account.label}` : ''}`;
  return (
    <li className="account-card">
      <div className="account-heading">
        <div className="account-avatar" aria-hidden="true" title={iconHint}>{icon && failedIcon !== icon ? <img src={icon} alt="" width="24" height="24" referrerPolicy="no-referrer" onError={() => setFailedIcon(icon)} /> : account.issuer.slice(0, 1).toLocaleUpperCase()}</div>
        <div className="account-identity"><h3 dir="auto">{account.issuer}</h3>{account.label && <p dir="auto">{account.label}</p>}</div>
      </div>
      <div className="code-row">
        <button type="button" className="code-button" disabled={busy || current?.failed} onClick={() => onFill(account)} aria-label={t(`填充 ${name} 的验证码`, `Fill code for ${name}`)} aria-describedby={`code-${account.id}`} title={`${name}\n${t('点击填充当前验证码，无法填充时复制', 'Click to fill the current code. If filling fails, Auri copies it.')}\n${iconHint}`}>
          <span className="otp-code" aria-hidden="true">{current?.failed ? t('生成失败', 'Failed') : displayCode}</span>
          <span id={`code-${account.id}`} className="sr-only">{current?.failed ? t('验证码生成失败', 'Could not generate code') : code ? t(`验证码 ${code}`, `Code ${code}`) : t('正在生成验证码', 'Generating code')}</span>
        </button>
        <div ref={countdownElement} className="countdown" data-tone={tone}>
          <svg viewBox="0 0 36 36" aria-hidden="true"><circle className="countdown-track" cx="18" cy="18" r="15" /><circle ref={progress} className="countdown-value" cx="18" cy="18" r="15" pathLength="100" strokeDasharray="100 100" style={{ strokeDashoffset: offset }} /></svg>
          <span aria-hidden="true">{remaining}</span><span className="sr-only">{t(`${remaining} 秒后更新`, `Updates in ${remaining} ${remaining === 1 ? 'second' : 'seconds'}`)}</span>
        </div>
      </div>
      {current?.failed && <p className="card-error" role="alert">{t('无法生成验证码，请检查密钥参数后重试。', 'Could not generate a code. Check the key settings and try again.')}</p>}
    </li>
  );
}
