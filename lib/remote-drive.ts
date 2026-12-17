import { t } from './i18n';
import { BackupError } from './remote-crypto';
import { readMetadata, readText, strongEtag, type RemoteFile, type RequestFile } from './remote-http';

const scope = 'https://www.googleapis.com/auth/drive.appdata';
const filename = 'auri-backup.json';
const files = 'https://www.googleapis.com/drive/v3/files';
const uploads = 'https://www.googleapis.com/upload/drive/v3/files';

export interface DriveIdentity {
  extensionId: string;
  getRedirectURL: () => string;
  launchWebAuthFlow: (url: string) => Promise<string | undefined>;
}

export function driveRedirect(id: string) {
  return `https://${id}.chromiumapp.org/`;
}

export async function authorizeDrive(clientId: string, identity: DriveIdentity) {
  const state = crypto.randomUUID();
  try {
    const redirect = identity.getRedirectURL();
    if (redirect !== driveRedirect(identity.extensionId)) throw new Error();
    const params = new URLSearchParams({ client_id: clientId, response_type: 'token', redirect_uri: redirect,
      scope, state, prompt: 'select_account' });
    const result = await identity.launchWebAuthFlow(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
    if (!result || result.split('#', 1)[0] !== redirect) throw new Error();
    const response = new URLSearchParams(new URL(result).hash.slice(1));
    const token = response.get('access_token');
    if (response.has('error') || response.get('state') !== state || response.getAll('state').length !== 1 ||
        response.getAll('access_token').length !== 1 || response.get('token_type')?.toLowerCase() !== 'bearer' ||
        (response.has('scope') && response.get('scope') !== scope) || !token || !/^[!-~]+$/.test(token)) throw new Error();
    return token;
  } catch {
    throw new BackupError(t('Google 授权未完成。请核对客户端 ID、重定向 URI 和应用访问权限。', 'Google authorization did not finish. Check the client ID, redirect URI, and app access permissions.'));
  }
}

async function findFile(request: RequestFile) {
  const query = new URLSearchParams({ spaces: 'appDataFolder', q: `name = '${filename}' and trashed = false`,
    pageSize: '2', fields: 'nextPageToken,incompleteSearch,files(id,version)' });
  let found: { id: string; version: string } | null = null;
  for (let page = 0; page < 5; page++) {
    const result = await readMetadata(await request(`${files}?${query}`));
    if (!Array.isArray(result.files) || result.incompleteSearch) throw new BackupError(t('无法确认 Google Drive 备份位置。', 'Could not verify the Google Drive backup location.'));
    for (const entry of result.files) {
      if (found) throw new BackupError(t('Google Drive 中有多个同名备份，为保护数据已停止操作。', 'Google Drive contains multiple backups with the same name. Auri stopped to protect your data.'));
      if (typeof entry?.id !== 'string' || !/^[\w-]+$/.test(entry.id) || typeof entry.version !== 'string') {
        throw new BackupError(t('Google Drive 文件信息无效。', 'Invalid Google Drive file information.'));
      }
      found = { id: entry.id, version: entry.version };
    }
    if (!result.nextPageToken) return found;
    if (typeof result.nextPageToken !== 'string') break;
    query.set('pageToken', result.nextPageToken);
  }
  throw new BackupError(t('无法确认 Google Drive 备份位置。', 'Could not verify the Google Drive backup location.'));
}

export async function driveFile(request: RequestFile): Promise<RemoteFile> {
  const file = await findFile(request);
  const content = file ? await readText(await request(`${files}/${file.id}?alt=media`)) : null;
  return { content, async write(text) {
    if (file) {
      // Drive v3 exposes a monotonically increasing version even when there is no HTTP ETag.
      const current = await request(`${files}/${file.id}?fields=version`);
      const etag = strongEtag(current);
      if ((await readMetadata(current)).version !== file.version) throw new BackupError(t('远端文件已变化，请核对后重试。', 'The remote file has changed. Review it and try again.'));
      const result = await readMetadata(await request(`${uploads}/${file.id}?uploadType=media&fields=id`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json', ...(etag && { 'If-Match': etag }) }, body: text,
      }));
      if (result.id !== file.id) throw new BackupError(t('无法确认 Google Drive 更新结果。', 'Could not verify the Google Drive update.'));
      return;
    }
    const boundary = `auri-${crypto.randomUUID()}`;
    const metadata = JSON.stringify({ name: filename, parents: ['appDataFolder'], mimeType: 'application/json' });
    const result = await readMetadata(await request(`${uploads}?uploadType=multipart&fields=id`, {
      method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body: `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
        `--${boundary}\r\nContent-Type: application/json\r\n\r\n${text}\r\n--${boundary}--\r\n`,
    }));
    if (typeof result.id !== 'string' || !result.id) throw new BackupError(t('无法确认 Google Drive 上传结果。', 'Could not verify the Google Drive upload.'));
  } };
}
