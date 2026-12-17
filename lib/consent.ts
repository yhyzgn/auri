const CONSENT_KEY = 'auri-data-use-consent';
export const CONSENT_VERSION = '2026-12-17-browser-sync';

export function readDataUseConsent(): boolean {
  try {
    return localStorage.getItem(CONSENT_KEY) === CONSENT_VERSION;
  } catch {
    return false;
  }
}

export function writeDataUseConsent(): void {
  localStorage.setItem(CONSENT_KEY, CONSENT_VERSION);
}
