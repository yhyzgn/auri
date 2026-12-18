export type LanguagePreference = 'system' | 'zh-CN' | 'en';
const STORAGE_KEY = 'auri-language';

export function readLanguagePreference(): LanguagePreference {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === 'zh-CN' || value === 'en' ? value : 'system';
  } catch {
    return 'system';
  }
}

export function writeLanguagePreference(value: LanguagePreference): void {
  localStorage.setItem(STORAGE_KEY, value);
}

// UI language stays on this device; older synced preferences keep their format.
const preference = readLanguagePreference();
const extension = (globalThis as typeof globalThis & { chrome?: { i18n?: { getUILanguage(): string } } }).chrome;
export const language = preference !== 'system' ? preference
  : !extension?.i18n || /^zh(?:-|$)/i.test(extension.i18n.getUILanguage()) ? 'zh-CN' : 'en';

export function t(zh: string, en: string): string {
  return language === 'zh-CN' ? zh : en;
}
