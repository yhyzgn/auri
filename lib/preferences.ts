import { t } from './i18n';
import { openDatabase } from './storage';

export interface Preferences {
  theme: 'system' | 'light' | 'dark';
  compact: boolean;
  autoFilter: boolean;
}

export const DEFAULT_PREFERENCES: Preferences = {
  theme: 'system',
  compact: false,
  autoFilter: true,
};

const STORAGE_KEY = 'auri-preferences';

export function validatePreferences(value: unknown): Preferences {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(t('偏好设置数据无效：应为包含主题、紧凑排列和自动筛选选项的对象。', 'Invalid preferences. Expected theme, compact layout and site filtering settings.'));
  }
  const record = value as Record<string, unknown>;
  if (Object.keys(record).length !== 3 ||
      (record.theme !== 'system' && record.theme !== 'light' && record.theme !== 'dark') ||
      typeof record.compact !== 'boolean' || typeof record.autoFilter !== 'boolean') {
    throw new Error(t('偏好设置数据无效：主题必须为 system、light 或 dark，compact 和 autoFilter 必须为布尔值，且不能包含其他字段。', 'Invalid preferences. Check your theme, compact layout and site filtering settings.'));
  }
  return { theme: record.theme, compact: record.compact, autoFilter: record.autoFilter };
}

function legacyPreferences(): Preferences {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === null) return { ...DEFAULT_PREFERENCES };
  let value: unknown;
  try {
    value = JSON.parse(stored);
  } catch {
    throw new Error(t('偏好设置数据损坏：无法解析本地设置，请重新保存偏好设置。', 'Saved preferences are damaged. Save your preferences again.'));
  }
  return validatePreferences(value);
}

// Extension workers cannot access localStorage. Migrate once from an approved page.
export async function readPreferences(): Promise<Preferences> {
  const db = await openDatabase();
  const tx = db.transaction('vault', 'readwrite');
  const store = tx.objectStore('vault');
  const request = store.get('preferences');
  db.close();
  const result = await new Promise<Preferences>((resolve, reject) => {
    let value: Preferences;
    request.onsuccess = () => {
      try {
        value = request.result === undefined ? legacyPreferences() : validatePreferences(request.result);
        if (request.result === undefined) store.add(value, 'preferences');
      } catch (error) {
        reject(error);
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve(value);
    tx.onabort = () => reject(new Error(t('无法读取偏好设置。', 'Could not read preferences.')));
  });
  if (typeof localStorage !== 'undefined') localStorage.removeItem(STORAGE_KEY);
  return result;
}

export async function writePreferences(value: Preferences): Promise<void> {
  const valid = validatePreferences(value);
  const db = await openDatabase();
  const tx = db.transaction('vault', 'readwrite');
  db.close();
  tx.objectStore('vault').put(valid, 'preferences');
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(new Error(t('偏好设置未能保存。', 'Could not save preferences.')));
  });
}
