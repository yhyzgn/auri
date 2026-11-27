import { useEffect, useRef, type FormEvent } from 'react';
import { accountIcon } from '../../lib/account-presentation';
import type { Account } from '../../lib/types';

type Submit = (event: FormEvent<HTMLFormElement>) => void;

export function AddAccountForm({ busy, onSubmit, onScan }: { busy: boolean; onSubmit: Submit; onScan: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); }, []);
  return (
    <section className="panel" aria-labelledby="add-heading">
      <div className="section-heading"><h2 id="add-heading">添加密钥</h2></div>
      <p className="hint">从服务的两步验证设置中获取手动设置密钥，或框选网页上的二维码。</p>
      <button type="button" className="qr-scan-button" disabled={busy} onClick={onScan}>从网页框选二维码</button>
      <p className="hint">框选后临时截取当前可见页面，仅在本地识别选区；截图不保存、不上传。按 Esc 取消。</p>
      <form onSubmit={onSubmit}>
        <fieldset disabled={busy}>
          <label htmlFor="issuer">密钥名称</label>
          <input ref={input} id="issuer" name="issuer" maxLength={200} placeholder="例如：邮箱服务" required autoComplete="off" />
          <label htmlFor="account-label">备注（可选）</label>
          <input id="account-label" name="label" maxLength={200} placeholder="用于辨认这条密钥" autoComplete="off" />
          <label htmlFor="account-secret">设置密钥（Base32）</label>
          <input id="account-secret" name="secret" type="password" maxLength={1024} required autoComplete="off" spellCheck={false} autoCapitalize="characters" aria-describedby="secret-hint" />
          <p id="secret-hint" className="hint">密钥仅保存在本地，未加密；请勿填入登录密码或验证码。</p>
          <div className="parameter-grid">
            <div><label htmlFor="algorithm">算法</label><select id="algorithm" name="algorithm" defaultValue="SHA-1"><option>SHA-1</option><option>SHA-256</option><option>SHA-512</option></select></div>
            <div><label htmlFor="digits">位数</label><select id="digits" name="digits" defaultValue="6"><option value="6">6 位</option><option value="8">8 位</option></select></div>
            <div><label htmlFor="period">周期（秒）</label><input id="period" name="period" type="number" min={1} max={300} step={1} defaultValue={30} required /></div>
          </div>
          <p className="hint">参数必须与服务提供的设置一致。</p>
          <label htmlFor="account-domains">匹配网站（可选）</label>
          <textarea id="account-domains" name="domains" rows={3} maxLength={26000} placeholder={'example.com\n*.example.com'} autoComplete="off" spellCheck={false} aria-describedby="account-domains-hint" />
          <p id="account-domains-hint" className="hint">每行一个域名，可填写多个。*.example.com 匹配子域名，不含 example.com；留空则根据密钥名称自动匹配网站。图标优先使用唯一精确域名；没有规则或规则为通配符、多域名时，按名称完整匹配本地中外常用站点字典，命中后直接请求该站点图标，无需手填域名。字典不修改匹配规则，不使用备注或密钥，也不猜测未知名称的网址。</p>
          <button type="submit" className="primary full">{busy ? '正在保存…' : '保存密钥'}</button>
        </fieldset>
      </form>
    </section>
  );
}

export function RestoreForm({ busy, onSubmit }: { busy: boolean; onSubmit: Submit }) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); }, []);
  return (
    <section className="panel restore-panel" aria-labelledby="restore-heading">
      <div className="section-heading"><h2 id="restore-heading">恢复备份</h2></div>
      <p className="hint" id="restore-warning">备份包含明文密钥，请勿分享或上传。恢复将替换全部当前密钥，而非合并；验证后仍需明确确认。旧版加密记录会先在本地归档保留。</p>
      <form onSubmit={onSubmit}>
        <fieldset disabled={busy}>
          <label htmlFor="backup-file">Auri 备份文件</label>
          <input ref={input} id="backup-file" type="file" name="backup" accept=".json,application/json" required aria-describedby="backup-limit restore-warning" />
          <p className="hint" id="backup-limit">仅支持 Auri 备份，文件大小不超过 1 MiB。</p>
          <button type="submit" className="primary full">{busy ? '正在验证…' : '验证备份并继续'}</button>
        </fieldset>
      </form>
    </section>
  );
}

export function ImportForm({ busy, onSubmit }: { busy: boolean; onSubmit: Submit }) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); }, []);
  return (
    <section className="panel" aria-labelledby="import-heading">
      <div className="section-heading"><h2 id="import-heading">导入密钥</h2></div>
      <p className="hint" id="import-warning">明文密钥文件包含敏感信息，请勿分享或上传。密钥仅在本地校验并合并，不会替换现有密钥；相同密钥与验证参数的记录会跳过。旧版加密记录需确认替换，并会先在本地归档保留。</p>
      <form onSubmit={onSubmit} aria-labelledby="import-heading">
        <fieldset disabled={busy}>
          <label htmlFor="import-file">密钥文本文件</label>
          <input ref={input} id="import-file" type="file" name="otp-file" accept=".txt,text/plain" required aria-describedby="import-limit import-warning" />
          <p className="hint" id="import-limit">UTF-8 .txt 文件，每行一个 otpauth://totp 地址；不超过 1 MiB、1000 条密钥。全部校验通过后才会保存。</p>
          <button type="submit" className="primary full">{busy ? '正在导入…' : '导入'}</button>
        </fieldset>
      </form>
    </section>
  );
}

export function DomainRulesForm({ account, busy, onSubmit }: {
  account: Account; busy: boolean; onSubmit: Submit;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const icon = accountIcon(account);
  useEffect(() => { input.current?.focus(); }, []);
  return (
    <section className="panel" aria-labelledby="domains-heading">
      <div className="section-heading"><h2 id="domains-heading">匹配网站</h2></div>
      <p className="hint">{account.issuer}{account.label ? ` · ${account.label}` : ''}</p>
      <form onSubmit={onSubmit}>
        <fieldset disabled={busy}>
          <label htmlFor="edit-domains">网站域名</label>
          <textarea ref={input} id="edit-domains" name="domains" rows={4} maxLength={26000} defaultValue={account.domains?.join('\n') ?? ''} placeholder={'example.com\n*.example.com\nlogin.example.net'} autoComplete="off" spellCheck={false} aria-describedby="edit-domains-hint edit-icon-hint" />
          <p id="edit-domains-hint" className="hint">每行一个域名，也可用逗号分隔。精确域名仅匹配自身；*.example.com 匹配各级子域名，不含主域名。不填网址协议、路径或端口。最多 100 条；填写后优先使用这些规则，留空恢复按密钥名称自动匹配。</p>
          <p id="edit-icon-hint" className="hint">网站图标优先使用唯一精确域名，否则有效规则可回退到本地站点字典（仅完整名称别名匹配）。{icon ? <>当前已保存配置计划请求：<code>{icon}</code>。</> : '当前已保存配置不请求图标：名称未命中字典且没有唯一精确域名，或规则无效。'} 此处不会预览或请求图标；返回密钥列表后才可能请求，网站可观察请求信息。网络、浏览器策略或网站未提供此图标时显示首字母，不影响验证码；无需为图标改变需要保留的匹配规则，清空规则仍可能使用字典图标。</p>
          <button type="submit" className="primary full">{busy ? '正在保存…' : '保存匹配网站'}</button>
        </fieldset>
      </form>
    </section>
  );
}
