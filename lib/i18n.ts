// Resolve the same language as the installed extension's manifest. Non-browser tests use Chinese fixtures.
const extension = (globalThis as typeof globalThis & { chrome?: { i18n?: { getMessage(name: string): string } } }).chrome;
export const language = !extension?.i18n || extension.i18n.getMessage('language') === 'zh-CN' ? 'zh-CN' : 'en';

export function t(zh: string, en: string): string {
  return language === 'zh-CN' ? zh : en;
}
