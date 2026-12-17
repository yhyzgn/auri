import { expect, test } from 'bun:test';
import { DEFAULT_PREFERENCES, type Preferences } from '../lib/preferences';
import { validateAccount } from '../lib/otp';
import type { Account } from '../lib/types';
import { mergeSync, parseContributions, type Contributions, type Snapshot } from '../lib/sync-merge';

const SECRET_A = 'JBSWY3DPEHPK3PXP';
const SECRET_B = 'GEZDGNBVGY3TQOJQ';

const fixtureId = (value: number): string =>
  `00000000-0000-4000-8000-${value.toString(16).padStart(12, '0')}`;

function fixtureAccount(value: number, patch: Partial<Account> = {}): Account {
  return validateAccount({
    id: fixtureId(value),
    issuer: 'Synthetic',
    label: `Fixture ${value}`,
    secret: SECRET_A,
    algorithm: 'SHA-1',
    digits: 6,
    period: 30,
    ...patch,
  });
}

function preferences(patch: Partial<Preferences> = {}): Preferences {
  return { ...DEFAULT_PREFERENCES, ...patch };
}

function snapshot(accounts: Account[], values: Preferences = preferences()): Snapshot {
  return { accounts, preferences: values };
}

type DeviceState = {
  snapshot: Snapshot;
  previous: Snapshot | null;
  own: Contributions | undefined;
};

function syncDevices(names: string[], states: Record<string, DeviceState>): void {
  const documents = new Map<string, Contributions>();
  for (const [name, state] of Object.entries(states)) {
    if (state.own) documents.set(name, state.own);
  }
  const results = new Map<string, { snapshot: Snapshot; own: Contributions }>();
  for (const name of names) {
    const state = states[name]!;
    results.set(name, mergeSync(name, state.snapshot, state.previous, documents));
  }
  for (const name of names) {
    const state = states[name]!;
    const result = results.get(name)!;
    state.previous = result.snapshot;
    state.snapshot = result.snapshot;
    state.own = result.own;
  }
}

test('parseContributions strictly validates JSON contribution documents', () => {
  const account = fixtureAccount(1);
  const valid: Contributions = {
    accounts: {
      [account.id]: { clock: 1, account, origin: 'device-a', created: 1 },
    },
    preferences: {
      theme: { clock: 2, value: null },
      compact: { clock: 3, value: true },
      autoFilter: { clock: 4, value: false },
    },
  };
  const parsed = parseContributions(JSON.parse(JSON.stringify(valid)));
  expect(parsed).toEqual(valid);
  expect(parsed.accounts[account.id]).not.toBe(valid.accounts[account.id]);
  expect(parseContributions({ accounts: {}, preferences: {} })).toEqual({ accounts: {}, preferences: {} });
  const tombstone = {
    accounts: { [account.id]: { clock: 1, account: null, origin: 'device-a', created: 1 } },
    preferences: {},
  };
  expect(parseContributions(tombstone)).toEqual(tombstone);

  const entry = { clock: 1, account, origin: 'device-a', created: 1 };
  const invalid: unknown[] = [
    null, [], 'text', 1,
    {}, { accounts: {} }, { accounts: {}, preferences: {} , extra: true },
    { accounts: [], preferences: {} }, { accounts: {}, preferences: [] },
    { accounts: { bad: entry }, preferences: {} },
    { accounts: { [fixtureId(2)]: entry }, preferences: {} },
    { accounts: { [account.id]: { ...entry, extra: true } }, preferences: {} },
    { accounts: { [account.id]: { ...entry, clock: 0 } }, preferences: {} },
    { accounts: { [account.id]: { ...entry, clock: 1.5 } }, preferences: {} },
    { accounts: { [account.id]: { ...entry, clock: Number.MAX_SAFE_INTEGER + 1 } }, preferences: {} },
    { accounts: { [account.id]: { ...entry, created: 0 } }, preferences: {} },
    { accounts: { [account.id]: { ...entry, origin: '' } }, preferences: {} },
    { accounts: { [account.id]: { ...entry, origin: 'bad\ndevice' } }, preferences: {} },
    { accounts: { [account.id]: { ...entry, account: { ...account, secret: 'MZ' } } }, preferences: {} },
    { accounts: { [account.id]: { ...entry, account: { ...account, injected: true } } }, preferences: {} },
    { accounts: {}, preferences: { unknown: { clock: 1, value: true } } },
    { accounts: {}, preferences: { theme: { clock: 1, value: 'blue' } } },
    { accounts: {}, preferences: { compact: { clock: 1, value: 'true' } } },
    { accounts: {}, preferences: { autoFilter: { clock: 0, value: true } } },
    { accounts: {}, preferences: { autoFilter: { clock: 1, value: true, extra: true } } },
  ];
  for (const value of invalid) expect(() => parseContributions(value)).toThrow();
});

test('first activation seeds existing data and lets remote preferences override local defaults', () => {
  const account = fixtureAccount(10);
  const initial = mergeSync('device-a', snapshot([account]), null, new Map<string, Contributions>());
  expect(initial.snapshot).toEqual(snapshot([account]));
  expect(initial.own).toEqual({
    accounts: { [account.id]: { clock: 1, account, origin: 'device-a', created: 1 } },
    preferences: {},
  });

  const remote: Contributions = {
    accounts: {},
    preferences: {
      theme: { clock: 1, value: 'dark' },
      compact: { clock: 1, value: true },
      autoFilter: { clock: 1, value: false },
    },
  };
  const joined = mergeSync(
    'device-b', snapshot([]), null, new Map<string, Contributions>([['device-a', remote]]),
  );
  expect(joined.snapshot.preferences).toEqual({ theme: 'dark', compact: true, autoFilter: false });
  expect(joined.own).toEqual({ accounts: {}, preferences: {} });

  const custom = mergeSync(
    'device-c',
    snapshot([], preferences({ compact: true })),
    null,
    new Map<string, Contributions>([
      ['device-a', { accounts: {}, preferences: { theme: { clock: 1, value: 'dark' } } }],
    ]),
  );
  expect(custom.own.preferences).toEqual({ compact: { clock: 1, value: true } });
  expect(custom.snapshot.preferences).toEqual({ theme: 'dark', compact: true, autoFilter: true });

  const reset = mergeSync(
    'device-a',
    snapshot([], preferences({ theme: 'dark' })),
    snapshot([], preferences({ theme: 'dark' })),
    new Map<string, Contributions>([
      ['device-b', { accounts: {}, preferences: { theme: { clock: 5, value: null } } }],
    ]),
  );
  expect(reset.snapshot.preferences.theme).toBe('system');
});

test('two devices merge independent additions, preserve local order, and do not ping-pong', () => {
  const first = fixtureAccount(20, { issuer: 'First' });
  const second = fixtureAccount(21, { issuer: 'Second', secret: SECRET_B });
  const states: Record<string, DeviceState> = {
    'device-a': { snapshot: snapshot([first]), previous: null, own: undefined },
    'device-b': { snapshot: snapshot([second]), previous: null, own: undefined },
  };
  syncDevices(['device-a', 'device-b'], states);
  expect(states['device-a']!.own!.accounts[first.id]).toEqual({
    clock: 1, account: first, origin: 'device-a', created: 1,
  });
  expect(states['device-b']!.own!.accounts[second.id]).toEqual({
    clock: 1, account: second, origin: 'device-b', created: 1,
  });
  expect(states['device-a']!.own!.accounts[second.id]).toBeUndefined();

  syncDevices(['device-a', 'device-b'], states);
  expect(states['device-a']!.snapshot.accounts.map((account) => account.id)).toEqual([first.id, second.id]);
  expect(states['device-b']!.snapshot.accounts.map((account) => account.id)).toEqual([second.id, first.id]);
  const byId = (value: Snapshot) =>
    Object.fromEntries(value.accounts.map((account) => [account.id, account]));
  expect(byId(states['device-a']!.snapshot)).toEqual(byId(states['device-b']!.snapshot));
  expect(states['device-a']!.own!.accounts[second.id]).toBeUndefined();
  expect(states['device-b']!.own!.accounts[first.id]).toBeUndefined();

  const ownA = JSON.stringify(states['device-a']!.own);
  const ownB = JSON.stringify(states['device-b']!.own);
  const snapA = JSON.stringify(states['device-a']!.snapshot);
  const snapB = JSON.stringify(states['device-b']!.snapshot);
  syncDevices(['device-a', 'device-b'], states);
  expect(JSON.stringify(states['device-a']!.own)).toBe(ownA);
  expect(JSON.stringify(states['device-b']!.own)).toBe(ownB);
  expect(JSON.stringify(states['device-a']!.snapshot)).toBe(snapA);
  expect(JSON.stringify(states['device-b']!.snapshot)).toBe(snapB);
});

test('deduplicates independently imported identical keys and never resurrects a deleted duplicate', () => {
  const sharedA = fixtureAccount(30, { issuer: 'Shared A' });
  const sharedB = fixtureAccount(31, { issuer: 'Shared B' });
  const states: Record<string, DeviceState> = {
    'device-a': { snapshot: snapshot([sharedA]), previous: null, own: undefined },
    'device-b': { snapshot: snapshot([sharedB]), previous: null, own: undefined },
  };
  syncDevices(['device-a', 'device-b'], states);
  syncDevices(['device-a', 'device-b'], states);

  const aState = states['device-a']!;
  const bState = states['device-b']!;
  expect(aState.snapshot.accounts.map((account) => account.id)).toEqual([sharedA.id]);
  expect(bState.snapshot.accounts.map((account) => account.id)).toEqual([sharedA.id]);
  expect(bState.snapshot.accounts[0]).toEqual(sharedA);
  expect(aState.own!.accounts[sharedB.id]).toEqual({
    clock: 2, account: null, origin: 'device-b', created: 1,
  });
  expect(bState.own!.accounts[sharedB.id]).toEqual({
    clock: 2, account: null, origin: 'device-b', created: 1,
  });
  expect(bState.own!.accounts[sharedA.id]).toBeUndefined();

  const ownA = JSON.stringify(aState.own);
  syncDevices(['device-a', 'device-b'], states);
  expect(JSON.stringify(aState.own)).toBe(ownA);
  expect(aState.snapshot).toEqual(snapshot([sharedA]));

  aState.snapshot = snapshot([]);
  syncDevices(['device-a'], states);
  expect(aState.snapshot).toEqual(snapshot([]));
  syncDevices(['device-a', 'device-b'], states);
  expect(bState.snapshot).toEqual(snapshot([]));
  syncDevices(['device-a', 'device-b'], states);
  expect(aState.snapshot).toEqual(snapshot([]));
  expect(bState.snapshot).toEqual(snapshot([]));

  aState.snapshot = snapshot([sharedA]);
  syncDevices(['device-a'], states);
  syncDevices(['device-a', 'device-b'], states);
  expect(aState.snapshot.accounts.map((account) => account.id)).toEqual([sharedA.id]);
  expect(bState.snapshot.accounts.map((account) => account.id)).toEqual([sharedA.id]);
});

test('keeps pre-existing local duplicate entries and suppresses a remote copy', () => {
  const first = fixtureAccount(40, { issuer: 'Local copy one' });
  const second = fixtureAccount(41, { issuer: 'Local copy two' });
  const remote = fixtureAccount(42, { issuer: 'Remote copy' });
  const local = mergeSync('device-a', snapshot([first, second]), null, new Map<string, Contributions>());
  expect(local.snapshot.accounts.map((account) => account.id)).toEqual([first.id, second.id]);
  expect(local.own.accounts[first.id]!.account).toEqual(first);
  expect(local.own.accounts[second.id]!.account).toEqual(second);

  const remoteOwn: Contributions = {
    accounts: {
      [remote.id]: { clock: 1, account: remote, origin: 'device-b', created: 1 },
    },
    preferences: {},
  };
  const merged = mergeSync(
    'device-a',
    snapshot([first, second]),
    null,
    new Map<string, Contributions>([['device-b', remoteOwn]]),
  );
  expect(merged.snapshot.accounts.map((account) => account.id)).toEqual([first.id, second.id]);
  expect(merged.own.accounts[remote.id]).toEqual({
    clock: 2, account: null, origin: 'device-b', created: 1,
  });
});

test('resolves concurrent edits deterministically and lets deletes and restores order by clock', () => {
  const base = fixtureAccount(50, { issuer: 'Base' });
  const states: Record<string, DeviceState> = {
    'device-a': { snapshot: snapshot([base]), previous: null, own: undefined },
    'device-b': { snapshot: snapshot([]), previous: null, own: undefined },
  };
  syncDevices(['device-a'], states);
  syncDevices(['device-b'], states);
  expect(states['device-b']!.snapshot).toEqual(snapshot([base]));
  expect(states['device-b']!.own).toEqual({ accounts: {}, preferences: {} });

  states['device-a']!.snapshot = snapshot([{ ...base, issuer: 'Edit A' }]);
  states['device-b']!.snapshot = snapshot([{ ...base, issuer: 'Edit B' }]);
  syncDevices(['device-a', 'device-b'], states);
  expect(states['device-a']!.snapshot.accounts[0]!.issuer).toBe('Edit A');
  expect(states['device-b']!.snapshot.accounts[0]!.issuer).toBe('Edit B');

  syncDevices(['device-a', 'device-b'], states);
  expect(states['device-a']!.snapshot.accounts[0]!.issuer).toBe('Edit B');
  expect(states['device-b']!.snapshot.accounts[0]!.issuer).toBe('Edit B');
  const ownA = JSON.stringify(states['device-a']!.own);
  const ownB = JSON.stringify(states['device-b']!.own);
  syncDevices(['device-a', 'device-b'], states);
  expect(JSON.stringify(states['device-a']!.own)).toBe(ownA);
  expect(JSON.stringify(states['device-b']!.own)).toBe(ownB);

  states['device-a']!.snapshot = snapshot([]);
  syncDevices(['device-a'], states);
  expect(states['device-a']!.snapshot).toEqual(snapshot([]));
  expect(states['device-a']!.own!.accounts[base.id]).toEqual({
    clock: 3, account: null, origin: 'device-a', created: 1,
  });
  syncDevices(['device-a', 'device-b'], states);
  expect(states['device-b']!.snapshot).toEqual(snapshot([]));
  syncDevices(['device-a', 'device-b'], states);
  expect(states['device-b']!.snapshot).toEqual(snapshot([]));

  states['device-a']!.snapshot = snapshot([{ ...base, issuer: 'Restored' }]);
  syncDevices(['device-a'], states);
  expect(states['device-a']!.snapshot.accounts[0]!.issuer).toBe('Restored');
  expect(states['device-a']!.own!.accounts[base.id]).toEqual({
    clock: 4,
    account: { ...base, issuer: 'Restored' },
    origin: 'device-a',
    created: 1,
  });
  syncDevices(['device-a', 'device-b'], states);
  expect(states['device-b']!.snapshot.accounts[0]!.issuer).toBe('Restored');
});

test('merges preferences field by field with deterministic ties and default tombstones', () => {
  const states: Record<string, DeviceState> = {
    'device-a': { snapshot: snapshot([]), previous: null, own: undefined },
    'device-b': { snapshot: snapshot([]), previous: null, own: undefined },
  };
  syncDevices(['device-a', 'device-b'], states);
  expect(states['device-a']!.own).toEqual({ accounts: {}, preferences: {} });

  states['device-a']!.snapshot = snapshot([], preferences({ theme: 'dark' }));
  states['device-b']!.snapshot = snapshot([], preferences({ theme: 'light', compact: true }));
  syncDevices(['device-a', 'device-b'], states);
  syncDevices(['device-a', 'device-b'], states);
  expect(states['device-a']!.snapshot.preferences).toEqual({ theme: 'light', compact: true, autoFilter: true });
  expect(states['device-b']!.snapshot.preferences).toEqual({ theme: 'light', compact: true, autoFilter: true });
  expect(states['device-a']!.own!.preferences.theme).toEqual({ clock: 1, value: 'dark' });
  expect(states['device-b']!.own!.preferences).toEqual({
    theme: { clock: 1, value: 'light' },
    compact: { clock: 1, value: true },
  });

  states['device-a']!.snapshot = snapshot([], preferences({ theme: 'system', compact: true }));
  syncDevices(['device-a'], states);
  expect(states['device-a']!.own!.preferences.theme).toEqual({ clock: 2, value: null });
  expect(states['device-a']!.snapshot.preferences.theme).toBe('system');
  syncDevices(['device-a', 'device-b'], states);
  expect(states['device-b']!.snapshot.preferences.theme).toBe('system');

  states['device-b']!.snapshot = snapshot([], { ...states['device-b']!.snapshot.preferences, autoFilter: false });
  syncDevices(['device-b'], states);
  expect(states['device-b']!.own!.preferences.autoFilter).toEqual({ clock: 3, value: false });
  syncDevices(['device-a', 'device-b'], states);
  expect(states['device-a']!.snapshot.preferences).toEqual({ theme: 'system', compact: true, autoFilter: false });
  expect(states['device-b']!.snapshot.preferences).toEqual({ theme: 'system', compact: true, autoFilter: false });
});

test('preserves current account order across updates and appends new accounts by id', () => {
  const first = fixtureAccount(62, { issuer: 'Local 62', period: 31 });
  const second = fixtureAccount(61, { issuer: 'Local 61', period: 32 });
  const state: DeviceState = { snapshot: snapshot([first, second]), previous: null, own: undefined };
  const states = { 'device-a': state };
  syncDevices(['device-a'], states);
  const updated = { ...first, issuer: 'Updated by peer' };
  const far = fixtureAccount(60, { issuer: 'New 60', period: 33 });
  const near = fixtureAccount(63, { issuer: 'New 63', period: 34 });
  const remote: Contributions = {
    accounts: {
      [first.id]: { clock: 5, account: updated, origin: 'device-a', created: 1 },
      [near.id]: { clock: 1, account: near, origin: 'device-b', created: 1 },
      [far.id]: { clock: 1, account: far, origin: 'device-b', created: 1 },
    },
    preferences: { theme: { clock: 4, value: 'dark' } },
  };
  const result = mergeSync(
    'device-a',
    snapshot([first, second]),
    snapshot([first, second]),
    new Map<string, Contributions>([['device-a', state.own!], ['device-b', remote]]),
  );
  expect(result.snapshot.accounts.map((account) => account.id)).toEqual([
    first.id, second.id, far.id, near.id,
  ]);
  expect(result.snapshot.accounts[0]!.issuer).toBe('Updated by peer');
  expect(result.snapshot.preferences.theme).toBe('dark');
  expect(result.own.accounts[far.id]).toBeUndefined();
  expect(result.own.accounts[near.id]).toBeUndefined();
  expect(result.own.preferences).toEqual({});
});

test('fails safe on a UUID collision with distinct secrets and rejects invalid or excess inputs', () => {
  const one = fixtureAccount(70, { issuer: 'One' });
  const colliding = fixtureAccount(71, { id: one.id, issuer: 'Two', secret: SECRET_B });
  const remote: Contributions = {
    accounts: {
      [one.id]: { clock: 1, account: colliding, origin: 'device-b', created: 1 },
    },
    preferences: {},
  };
  const current = snapshot([one]);
  const before = JSON.stringify(current);
  expect(() => mergeSync(
    'device-a',
    current,
    null,
    new Map<string, Contributions>([['device-b', remote]]),
  )).toThrow();
  expect(JSON.stringify(current)).toBe(before);

  expect(() => mergeSync(
    'device-a',
    snapshot([]),
    null,
    new Map<string, Contributions>([['device-b', {} as never]]),
  )).toThrow();
  expect(() => mergeSync(
    'device-a',
    { accounts: [], preferences: { ...DEFAULT_PREFERENCES, extra: true } } as never,
    null,
    new Map<string, Contributions>(),
  )).toThrow();
  const many = Array.from({ length: 1001 }, (_, index) => fixtureAccount(2000 + index));
  expect(() => mergeSync('device-a', snapshot(many), null, new Map<string, Contributions>())).toThrow('1000');
});
