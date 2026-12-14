import { BackupError } from './remote-crypto';

export type RemoteTarget =
  | { provider: 'drive'; clientId: string }
  | { provider: 'webdav'; url: string }
  | { provider: 'github' | 'gitlab'; repository: string; branch: string; path: string };

const storageKey = 'auri-remote-location';
const unsafePath = /[\p{C}?#\\]/u;
const addressError = '请填写完整的 HTTPS 地址，不含登录信息、查询参数或片段。';

function fileUrl(input: string) {
  const parts = /^https:\/\/([^/]+)\/(.+)$/i.exec(input);
  if (!parts || input.length > 2048 || unsafePath.test(input) || /[\s@*%]/.test(parts[1]!)) {
    throw new BackupError(addressError);
  }
  try {
    for (const part of parts[2]!.split('/')) {
      const decoded = decodeURIComponent(part);
      if (!decoded.trim() || /^\.{1,2}$/.test(decoded) || unsafePath.test(decoded) || /[/%]/.test(decoded)) {
        throw new Error();
      }
    }
    const url = new URL(input);
    if (url.username || url.password || url.hostname.includes('*')) throw new Error();
    return url;
  } catch {
    throw new BackupError(addressError);
  }
}

function gitPath(value: string, ref = false) {
  if (!value || value.length > 512 || unsafePath.test(value) || value.includes('%') || !value.isWellFormed()) return false;
  if (ref && (/^[-@]|\.\.|@\{|[\s~^:*\[]/.test(value) || value === 'HEAD')) return false;
  return value.split('/').every(part => part && part.trim() === part && !/^\.{1,2}$|^\.git$|\.lock$|\.$/i.test(part) &&
    (!ref || !part.startsWith('.')));
}

// Always project onto an allowlist, including when reading or writing local storage.
export function validateTarget(input: RemoteTarget): RemoteTarget {
  const { provider } = input;
  if (provider === 'drive') {
    const clientId = input.clientId.trim();
    if (clientId.length > 256 || !/^\d+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId)) {
      throw new BackupError('请填写完整的 Google Web 应用客户端 ID。');
    }
    return { provider, clientId };
  }
  if (provider === 'webdav') return { provider, url: fileUrl(input.url.trim()).href };
  if (provider !== 'github' && provider !== 'gitlab') throw new BackupError('请选择备份位置。');
  const repo = fileUrl(input.repository.trim().replace(/\/$/, '').replace(/\.git$/i, ''));
  const segments = repo.pathname.slice(1).split('/');
  if (segments.length < 2 || (provider === 'github' && segments.length !== 2) ||
      segments.some(part => !/^[a-zA-Z0-9_.-]+$/.test(part) || /^\.git$/i.test(part))) {
    throw new BackupError('请填写包含所有者或群组和项目名的 HTTPS 仓库地址。');
  }
  if (!gitPath(input.branch, true) || !gitPath(input.path)) throw new BackupError('请检查分支名称和仓库内的相对文件路径。');
  return { provider, repository: repo.href, branch: input.branch, path: input.path };
}

export function targetOrigin(target: RemoteTarget) {
  if (target.provider === 'drive') return 'https://www.googleapis.com';
  if (target.provider === 'webdav') return new URL(target.url).origin;
  const repo = new URL(target.repository);
  return target.provider === 'github' && repo.origin === 'https://github.com' ? 'https://api.github.com' : repo.origin;
}

export function rememberedTarget(): RemoteTarget | null {
  try {
    const value = localStorage.getItem(storageKey);
    return value ? validateTarget(JSON.parse(value)) : null;
  } catch {
    return null;
  }
}

export function rememberTarget(target: RemoteTarget | null): boolean {
  try {
    if (target) localStorage.setItem(storageKey, JSON.stringify(validateTarget(target)));
    else localStorage.removeItem(storageKey);
    return true;
  } catch {
    return false;
  }
}
