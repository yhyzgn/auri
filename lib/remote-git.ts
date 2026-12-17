import { t } from './i18n';
import { BackupError, maxRemoteBytes } from './remote-crypto';
import { readMetadata, readText, type RemoteFile, type RequestFile } from './remote-http';
import { targetOrigin, type RemoteTarget } from './remote-target';

const commitMessage = 'Update encrypted Auri backup';
const invalid = t('仓库文件信息无效，请检查分支、文件路径和权限。', 'Invalid repository file information. Check the branch, file path, and permissions.');
const maxMetadataBytes = 2 * 1024 * 1024; // Base64 of the envelope, line wrapping and metadata.

function revision(value: unknown) {
  if (typeof value !== 'string' || !/^[a-f0-9]{40}([a-f0-9]{24})?$/i.test(value)) throw new BackupError(invalid);
  return value;
}

export async function gitFile(request: RequestFile, target: Extract<RemoteTarget, { repository: string }>): Promise<RemoteFile> {
  const { branch, path, repository } = target;
  const github = target.provider === 'github';
  const repo = new URL(repository);
  const origin = targetOrigin(target);
  const base = github ? `${origin}${repo.origin === 'https://github.com' ? '' : '/api/v3'}/repos${repo.pathname}` :
    `${origin}/api/v4/projects/${encodeURIComponent(repo.pathname.slice(1))}`;
  const url = github ? `${base}/contents/${path.split('/').map(encodeURIComponent).join('/')}` :
    `${base}/repository/files/${encodeURIComponent(path)}`;
  const response = await request(`${url}?ref=${encodeURIComponent(branch)}`, {
    allowMissing: true, headers: github ? { Accept: 'application/vnd.github.object+json' } : {},
  });
  let ref: string | undefined;
  let content: string | null = null;
  if (response.status !== 404) {
    const file = await readMetadata(response, maxMetadataBytes);
    if ((github && file.type !== 'file') || (github ? file.path : file.file_path) !== path ||
        typeof file.size !== 'number' || file.size > maxRemoteBytes || file.size <= 0) throw new BackupError(invalid);
    ref = revision(github ? file.sha : file.last_commit_id);
    if (github && file.encoding === 'none' && file.content === '') {
      // Contents omits data above 1 MiB. Read the immutable blob, never a returned download URL.
      content = await readText(await request(`${base}/git/blobs/${ref}`, { headers: { Accept: 'application/vnd.github.raw+json' } }));
    } else {
      if (file.encoding !== 'base64' || typeof file.content !== 'string') throw new BackupError(invalid);
      content = atob(file.content);
    }
    if (content.length !== file.size) throw new BackupError(invalid);
  }
  return { content, async write(text) {
    const data = github ? { message: commitMessage, branch, content: btoa(text), sha: ref } :
      { commit_message: commitMessage, branch, encoding: 'base64', content: btoa(text), last_commit_id: ref };
    const result = await readMetadata(await request(url, {
      method: github || ref ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
    }), maxMetadataBytes);
    if (github) {
      if (!result.commit || typeof result.commit !== 'object' || !('sha' in result.commit)) throw new BackupError(invalid);
      revision(result.commit.sha);
    } else if (result.file_path !== path || result.branch !== branch) throw new BackupError(invalid);
  } };
}
