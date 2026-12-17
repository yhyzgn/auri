import { t } from './i18n';
import { InvalidSealed, isSealed, seal, unseal, type Sealed } from './local-crypto';
import type { Account, StoredVault, VaultRecord } from './types';
import { validateAccounts } from './vault';
import type { Preferences } from './preferences';

interface EncryptedVault {
  format: 'auri-local';
  version: 3;
  revision: string;
  sealed: Sealed;
}

const damaged = Symbol('damaged');
const recovery = Symbol('recovery');
type Primary = VaultRecord | EncryptedVault | typeof damaged | null;
const encoder = new TextEncoder();
const maxBytes = 1024 * 1024;
const conflict = t('保险库已在其他窗口更改。请重新打开 Auri 后再操作，未覆盖已有数据。', 'Your keys changed in another window. Reopen Auri and try again. Nothing was overwritten.');
const recoveryConflict = t('本地记录已不存在或已被修复，未覆盖任何数据。请重新读取保险库。', 'Local data has been removed or repaired. Reload your keys. Nothing was overwritten.');

function serialize(value: unknown): string {
  const text = JSON.stringify(value);
  if (encoder.encode(text).length > maxBytes) throw new Error(t('保险库不能超过 1 MiB。', 'Local key storage cannot exceed 1 MiB.'));
  return text;
}

function parseRecord(value: unknown): Exclude<Primary, null> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return damaged;
  const record = value as Record<string, unknown>;
  if (typeof record.revision !== 'string' || !record.revision.length) return damaged;
  const fields = Object.keys(record);
  if (fields.length === 2 && Object.hasOwn(record, 'envelope')) {
    return record.envelope && typeof record.envelope === 'object' && !Array.isArray(record.envelope)
      ? { revision: record.revision, envelope: record.envelope } : damaged;
  }
  if (fields.length !== 4 || record.format !== 'auri-local') return damaged;
  if (record.version === 3 && isSealed(record.sealed)) {
    return { format: 'auri-local', version: 3, revision: record.revision, sealed: record.sealed };
  }
  if (record.version !== 2 || !Object.hasOwn(record, 'accounts')) return damaged;
  try {
    const accounts = validateAccounts(record.accounts);
    serialize(record);
    return { format: 'auri-local', version: 2, revision: record.revision, accounts };
  } catch {
    return damaged;
  }
}

function context(revision: string): string {
  return `auri-local:v3:${revision}`;
}

async function encrypt(record: StoredVault): Promise<EncryptedVault> {
  const text = serialize(record);
  try {
    const sealed = await seal(text, context(record.revision));
    return { format: 'auri-local', version: 3, revision: record.revision, sealed };
  } catch (cause) {
    throw new Error(t('无法加密本地保险库，未覆盖已有数据。请重新打开 Auri。', 'Could not encrypt your keys. Reopen Auri. Nothing was overwritten.'), { cause });
  }
}

async function decode(value: Primary): Promise<VaultRecord | typeof damaged | null> {
  if (!value || value === damaged || !('sealed' in value)) return value;
  let text: string;
  try {
    text = await unseal(value.sealed, context(value.revision));
  } catch (cause) {
    if (cause instanceof InvalidSealed) return damaged;
    throw new Error(t('无法解密本地保险库。请重新打开 Auri，不要卸载扩展。', 'Could not decrypt your keys. Reopen Auri. Do not uninstall the extension.'), { cause });
  }
  try {
    const record = parseRecord(JSON.parse(text));
    return record !== damaged && 'accounts' in record && record.revision === value.revision ? record : damaged;
  } catch (cause) {
    if (cause instanceof SyntaxError) return damaged;
    throw cause;
  }
}

export function openDatabase(): Promise<IDBDatabase> {
  const { promise, resolve, reject } = Promise.withResolvers<IDBDatabase>();
  const request = indexedDB.open('auri', 1);
  let blocked = false;
  request.onupgradeneeded = () => request.result.createObjectStore('vault');
  request.onsuccess = () => {
    const database = request.result;
    if (blocked) {
      database.close();
      return;
    }
    database.onversionchange = () => database.close();
    resolve(database);
  };
  request.onerror = () => reject(new Error(t('无法打开本地保险库，请检查浏览器存储权限。', 'Could not open local storage. Check browser storage permissions.')));
  request.onblocked = () => {
    blocked = true;
    reject(new Error(t('保险库升级被其他窗口阻止，请关闭其他 Auri 窗口。', 'Close other Auri windows to finish upgrading local storage.')));
  };
  return promise;
}

async function readPrimary(): Promise<Primary> {
  const database = await openDatabase();
  const { promise, resolve, reject } = Promise.withResolvers<Primary>();
  const transaction = database.transaction('vault', 'readonly');
  // A stored undefined is corrupt. Only a missing cursor means the vault is empty.
  const request = transaction.objectStore('vault').openCursor('primary');
  transaction.oncomplete = () => resolve(request.result ? parseRecord(request.result.value) : null);
  transaction.onabort = () => reject(new Error(t('无法读取保险库。请重新打开 Auri；不要卸载扩展。', 'Could not read your keys. Reopen Auri. Do not uninstall the extension.')));
  database.close();
  return promise;
}

function equalBytes(left: Uint8Array, right: Uint8Array): boolean {
  if (left.byteLength !== right.byteLength) return false;
  for (let i = 0; i < left.byteLength; i++) if (left[i] !== right[i]) return false;
  return true;
}

function unchanged(before: Primary, current: Primary): boolean {
  if (before === current) return true;
  if (!before || !current || before === damaged || current === damaged || before.revision !== current.revision) return false;
  if ('envelope' in before) return 'envelope' in current;
  if ('accounts' in before) return 'accounts' in current && JSON.stringify(before) === JSON.stringify(current);
  // IndexedDB clones CryptoKeys. Compare the authenticated bytes as well as the revision.
  return 'sealed' in current && equalBytes(before.sealed.iv, current.sealed.iv) &&
    equalBytes(new Uint8Array(before.sealed.data), new Uint8Array(current.sealed.data));
}

// Web Crypto has already finished. Compare and replace synchronously in one IDB request callback.
async function replace(before: Primary, next: EncryptedVault | null, sync?: SyncCommit): Promise<boolean> {
  const database = await openDatabase();
  const { promise, resolve, reject } = Promise.withResolvers<boolean>();
  const transaction = database.transaction('vault', 'readwrite');
  const store = transaction.objectStore('vault');
  const request = store.openCursor('primary');
  let matched = false;
  let failure: unknown;
  request.onsuccess = () => {
    const current = request.result ? parseRecord(request.result.value) : null;
    if (!unchanged(before, current)) return;
    try {
      if (current && current !== damaged && 'envelope' in current) {
        store.add(current, `legacy-backup:${current.revision}`);
      }
      if (next) store.put(next, 'primary');
      if (sync) {
        const prefs = store.get('preferences');
        prefs.onsuccess = () => {
          if (JSON.stringify(prefs.result) !== JSON.stringify(sync.expectedPreferences)) {
            failure = new Error(conflict);
            transaction.abort();
            return;
          }
          store.put(sync.state, 'browser-sync');
          store.put(sync.preferences, 'preferences');
        };
      }
      matched = true;
    } catch (cause) {
      failure = cause;
      transaction.abort();
    }
  };
  transaction.oncomplete = () => resolve(matched);
  transaction.onabort = () => reject(new Error(t('保存失败，数据未写入。请检查磁盘空间和浏览器存储权限。', 'Nothing was saved. Check available disk space and browser storage permissions.'),
    { cause: failure ?? transaction.error }));
  database.close();
  return promise;
}

export async function readVault(): Promise<VaultRecord | null> {
  for (;;) {
    const primary = await readPrimary();
    const record = await decode(primary);
    if (record === damaged) throw new Error(t('保险库记录损坏。请保留本地数据，并使用独立备份恢复；不要卸载扩展。', 'Local data is damaged. Keep your local data and restore from a separate backup. Do not uninstall Auri.'));
    if (primary && primary !== damaged && 'accounts' in primary) {
      // A competing migration or edit won the race. Read its result instead of returning a stale snapshot.
      if (!await replace(primary, await encrypt(primary))) continue;
    }
    return record;
  }
}

async function save(accounts: Account[], expected: string | null | typeof recovery): Promise<StoredVault> {
  const record: StoredVault = { format: 'auri-local', version: 2,
    revision: crypto.randomUUID(), accounts: validateAccounts(accounts) };
  const primary = await readPrimary();
  const current = await decode(primary);
  if (expected === recovery) {
    if (current !== damaged) throw new Error(recoveryConflict);
  } else {
    if (current === damaged) throw new Error(t('保险库记录损坏，未覆盖已有数据。请保留本地数据，不要卸载扩展。', 'Local data is damaged. Nothing was overwritten. Keep your data and do not uninstall Auri.'));
    if ((current?.revision ?? null) !== expected) throw new Error(conflict);
  }
  if (!await replace(primary, await encrypt(record))) throw new Error(expected === recovery ? recoveryConflict : conflict);
  return record;
}

export function writeVault(accounts: Account[], expectedRevision: string | null): Promise<StoredVault> {
  return save(accounts, expectedRevision);
}

export function recoverVault(accounts: Account[]): Promise<StoredVault> {
  return save(accounts, recovery);
}

// A worker can stop between any two awaits. Keep the merge baseline and the
// data it describes in one transaction so remote changes never look like local edits.
interface SyncCommit {
  expectedRevision: string | null;
  expectedPreferences: Preferences;
  preferences: Preferences;
  accounts?: Account[];
  state: unknown;
}

export async function commitSync(sync: SyncCommit): Promise<void> {
  const primary = await readPrimary();
  if (primary === damaged || (primary && !('sealed' in primary)) ||
      (primary?.revision ?? null) !== sync.expectedRevision) throw new Error(conflict);
  const next = sync.accounts ? await encrypt({
    format: 'auri-local', version: 2, revision: crypto.randomUUID(), accounts: validateAccounts(sync.accounts),
  }) : null;
  if (!await replace(primary, next, sync)) throw new Error(conflict);
}
