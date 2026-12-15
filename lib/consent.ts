const CONSENT_KEY = 'auri-data-use-consent';
const CONSENT_VERSION = '2026-12-15-local-encryption';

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
