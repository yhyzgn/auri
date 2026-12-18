import { browser } from 'wxt/browser';

export const statusKey = 'auri-browser-sync';
export type SyncCommand = 'open' | 'enable' | 'disable' | 'changed';
export interface SyncStatus {
  consent: string;
  mode: 'auto' | 'on' | 'off';
  state: 'idle' | 'waiting' | 'ready' | 'capacity' | 'error' | 'missing' | 'legacy';

  revision?: string;
}

export async function requestSync(command: SyncCommand): Promise<SyncStatus | undefined> {
  try {
    return await browser.runtime.sendMessage({ sync: command });
  } catch {
    // An unavailable worker must not turn a committed local save into a failure.
    return undefined;
  }
}
