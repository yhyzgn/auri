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

function validatePreferences(value: unknown): Preferences {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('偏好设置数据无效：应为包含主题、紧凑排列和自动筛选选项的对象。');
  }
  const record = value as Record<string, unknown>;
  if (Object.keys(record).length !== 3 ||
      (record.theme !== 'system' && record.theme !== 'light' && record.theme !== 'dark') ||
      typeof record.compact !== 'boolean' || typeof record.autoFilter !== 'boolean') {
    throw new Error('偏好设置数据无效：主题必须为 system、light 或 dark，compact 和 autoFilter 必须为布尔值，且不能包含其他字段。');
  }
  return { theme: record.theme, compact: record.compact, autoFilter: record.autoFilter };
}

export function readPreferences(): Preferences {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === null) return { ...DEFAULT_PREFERENCES };
  let value: unknown;
  try {
    value = JSON.parse(stored);
  } catch {
    throw new Error('偏好设置数据损坏：无法解析本地设置，请重新保存偏好设置。');
  }
  return validatePreferences(value);
}

export function writePreferences(value: Preferences): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(validatePreferences(value)));
}
