import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { CONSENT_VERSION } from '../lib/consent';
import { writePreferences } from '../lib/preferences';
import { statusKey, type SyncCommand, type SyncStatus } from '../lib/sync-client';
import { synchronize } from '../lib/browser-sync';
import { SyncCapacityError } from '../lib/sync-packet';

async function run(command: SyncCommand | 'wake'): Promise<SyncStatus | undefined> {
  const stored = (await browser.storage.local.get(statusKey))[statusKey] as SyncStatus | undefined;
  // Only opening the popup after the renewed notice was accepted may renew sync consent.
  if (command !== 'open' && stored?.consent !== CONSENT_VERSION) return;
  const status: SyncStatus = {
    ...stored, consent: command === 'open' ? CONSENT_VERSION : stored!.consent, mode: stored?.mode ?? 'auto', state: 'idle',
  };
  if (command === 'disable') status.mode = 'off';
  if (command === 'enable') status.mode = 'on';
  if (command === 'enable' || command === 'disable') await browser.storage.local.set({ [statusKey]: status });
  if (status.mode !== 'off') {
    try {
      await browser.storage.sync.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
      await synchronize(status);
    } catch (error) {
      status.state = error instanceof SyncCapacityError ? 'capacity' : 'error';
    }
  }
  if (command === 'enable' || JSON.stringify(stored) !== JSON.stringify(status)) await browser.storage.local.set({ [statusKey]: status });
  if (status.mode === 'on') {
    if (!await browser.alarms.get(statusKey)) await browser.alarms.create(statusKey, { periodInMinutes: 5 });
  } else if (stored?.mode === 'on') await browser.alarms.clear(statusKey);
  return status;
}

export default defineBackground(() => {
  let queued = Promise.resolve<SyncStatus | undefined>(undefined);
  function enqueue(command: SyncCommand | 'wake') {
    queued = queued.then(() => run(command)).catch(() => undefined);
    return queued;
  }
  browser.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender.id !== browser.runtime.id || !sender.url?.startsWith(browser.runtime.getURL('/'))) return;
    if (message?.sync === 'preferences') {
      // The popup may close before IndexedDB even opens.
      void writePreferences(message.preferences).then(() => {
        void enqueue('changed');
        respond(true);
      }, () => respond(false));
      return true;
    }
    if (!['open', 'enable', 'disable', 'changed'].includes(message?.sync)) return;
    void enqueue(message.sync).then(respond);
    return true;
  });
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' && Object.keys(changes).some(key => /^(as|ad):/.test(key))) void enqueue('wake');
  });
  browser.alarms.onAlarm.addListener(alarm => { if (alarm.name === statusKey) void enqueue('wake'); });
  browser.runtime.onStartup.addListener(() => { void enqueue('wake'); });
  browser.runtime.onInstalled.addListener(() => { void enqueue('wake'); });
});
