import type { Account, StoredVault, VaultRecord } from './types';
import { validateAccounts } from './vault';

function isVaultRecord(value: unknown): value is VaultRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  if (typeof record.revision !== 'string' || !record.revision.length) return false;
  const fields = Object.keys(record);
  if (fields.length === 2 && Object.hasOwn(record, 'envelope')) {
    return !!record.envelope && typeof record.envelope === 'object' && !Array.isArray(record.envelope);
  }
  if (fields.length !== 4 || record.format !== 'auri-local' || record.version !== 2 ||
      !Object.hasOwn(record, 'accounts') || !Object.hasOwn(record, 'revision')) return false;
  try {
    validateAccounts(record.accounts);
    return new TextEncoder().encode(JSON.stringify(record)).length <= 1024 * 1024;
  } catch {
    return false;
  }
}

function createRecord(accounts: Account[]): StoredVault {
  const record: StoredVault = { format: 'auri-local', version: 2,
    revision: crypto.randomUUID(), accounts: validateAccounts(accounts) };
  if (new TextEncoder().encode(JSON.stringify(record)).length > 1024 * 1024) {
    throw new Error('保险库不能超过 1 MiB。');
  }
  return record;
}

function openDatabase(): Promise<IDBDatabase> {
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
  request.onerror = () => reject(new Error('无法打开本地保险库，请检查浏览器存储权限。'));
  request.onblocked = () => {
    blocked = true;
    reject(new Error('保险库升级被其他窗口阻止，请关闭其他 Auri 窗口。'));
  };
  return promise;
}

export async function readVault(): Promise<VaultRecord | null> {
  const database = await openDatabase();
  const { promise, resolve, reject } = Promise.withResolvers<VaultRecord | null>();
  const transaction = database.transaction('vault', 'readonly');
  const request = transaction.objectStore('vault').get('primary');
  transaction.oncomplete = () => {
    database.close();
    const value: unknown = request.result;
    if (value === undefined) {
      resolve(null);
    } else if (isVaultRecord(value)) {
      resolve(value);
    } else {
      reject(new Error('保险库记录损坏。请保留本地数据，并使用独立备份恢复；不要卸载扩展。'));
    }
  };
  transaction.onabort = () => {
    database.close();
    reject(new Error('无法读取保险库。请重新打开 Auri；不要卸载扩展。'));
  };
  return promise;
}

export async function writeVault(accounts: Account[], expectedRevision: string | null): Promise<StoredVault> {
  const record = createRecord(accounts);
  const database = await openDatabase();
  const { promise, resolve, reject } = Promise.withResolvers<StoredVault>();
  const transaction = database.transaction('vault', 'readwrite');
  const store = transaction.objectStore('vault');
  const request = store.get('primary');
  let failure = '保存失败，数据未写入。请检查磁盘空间和浏览器存储权限。';
  request.onsuccess = () => {
    const current: unknown = request.result;
    if (current !== undefined && !isVaultRecord(current)) {
      failure = '保险库记录损坏，未覆盖已有数据。请保留本地数据，不要卸载扩展。';
      transaction.abort();
      return;
    }
    if ((current === undefined ? null : current.revision) !== expectedRevision) {
      failure = '保险库已在其他窗口更改。请重新打开 Auri 后再操作，未覆盖已有数据。';
      transaction.abort();
      return;
    }
    if (current !== undefined && 'envelope' in current) {
      // Archive and replacement commit together, or neither does.
      store.add(current, `legacy-backup:${current.revision}`);
    }
    store.put(record, 'primary');
  };
  transaction.oncomplete = () => {
    database.close();
    resolve(record);
  };
  transaction.onabort = () => {
    database.close();
    reject(new Error(failure));
  };
  return promise;
}

export async function recoverVault(accounts: Account[]): Promise<StoredVault> {
  const record = createRecord(accounts);
  const database = await openDatabase();
  const { promise, resolve, reject } = Promise.withResolvers<StoredVault>();
  const transaction = database.transaction('vault', 'readwrite');
  const store = transaction.objectStore('vault');
  const request = store.get('primary');
  let changed = false;
  request.onsuccess = () => {
    const current: unknown = request.result;
    if (current === undefined || isVaultRecord(current)) {
      changed = true;
      transaction.abort();
      return;
    }
    store.put(record, 'primary');
  };
  transaction.oncomplete = () => {
    database.close();
    resolve(record);
  };
  transaction.onabort = () => {
    database.close();
    reject(new Error(changed
      ? '本地记录已不存在或已被修复，未覆盖任何数据。请重新读取保险库。'
      : '恢复保存失败，未确认写入。请保留备份并重新读取保险库。'));
  };
  return promise;
}
