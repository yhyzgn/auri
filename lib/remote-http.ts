import { t } from './i18n';
import { BackupError, maxRemoteBytes } from './remote-crypto';

export type RemoteFetch = (url: string, init: RequestInit) => Promise<Response>;
export type RequestFile = (url: string, options?: {
  method?: 'PUT' | 'POST' | 'PATCH'; headers?: Record<string, string>; body?: string; allowMissing?: boolean;
}) => Promise<Response>;
export type RemoteFile = { content: string | null; write: (text: string) => Promise<void> };

export function fileClient(fetchFile: RemoteFetch, signal: AbortSignal, auth: Record<string, string>): RequestFile {
  return async (url, options = {}) => {
    signal.throwIfAborted();
    const response = await fetchFile(url, {
      method: options.method ?? 'GET', headers: { ...auth, ...options.headers }, body: options.body,
      signal: AbortSignal.any([signal, AbortSignal.timeout(45000)]),
      redirect: 'error', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
    });
    if (response.status === 200 || (options.method && [201, 204].includes(response.status))) return response;
    void response.body?.cancel();
    if (response.status === 404 && options.allowMissing) return response;
    if (response.status === 401 || response.status === 403) throw new BackupError(t('未获得访问权限，请检查授权、凭据及读写权限。', 'Access denied. Check your authorization, credentials, and read/write permissions.'));
    if (response.status === 409 || response.status === 412) throw new BackupError(t('远端文件已变化或目录不存在，请核对后重试。', 'The remote file has changed or the folder does not exist. Check the location and try again.'));
    if (response.status === 404) throw new BackupError(t('未找到远端文件，请检查位置和访问权限。', 'Remote file not found. Check the location and access permissions.'));
    throw new BackupError(t(`远端服务返回错误（HTTP ${response.status}），请检查配置后重试。`, `The remote service returned an error (HTTP ${response.status}). Check your settings and try again.`));
  };
}

export async function readText(response: Response, limit = maxRemoteBytes): Promise<string> {
  const tooLarge = t('远端文件太大，已停止读取。', 'The remote file is too large. Auri stopped reading it.');
  if (Number(response.headers.get('content-length')) > limit) {
    void response.body?.cancel();
    throw new BackupError(tooLarge);
  }
  const reader = response.body?.getReader();
  if (!reader) throw new BackupError(t('远端文件为空。', 'The remote file is empty.'));
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let result = '';
  let remaining = limit;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return result + decoder.decode();
      remaining -= value.byteLength;
      if (remaining < 0) throw new BackupError(tooLarge);
      result += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
    void response.body?.cancel().catch(() => {});
  }
}

export async function readMetadata(response: Response, limit = 65536): Promise<Record<string, unknown>> {
  const value: unknown = JSON.parse(await readText(response, limit));
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BackupError(t('远端文件信息无效。', 'Invalid remote file information.'));
  return value as Record<string, unknown>;
}

export function strongEtag(response: Response) {
  const tag = response.headers.get('etag');
  return tag && /^"[!#-~]*"$/.test(tag) ? tag : null;
}
