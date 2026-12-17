import { DEFAULT_PREFERENCES, validatePreferences, type Preferences } from './preferences';
import type { Account } from './types';
import { validateAccount } from './otp';
import { validateAccounts } from './vault';

export type Snapshot = {
  accounts: Account[];
  preferences: Preferences;
};

export interface AccountChange {
  clock: number;
  account: Account | null;
  origin: string;
  created: number;
}

export interface PreferenceChange<T> {
  clock: number;
  value: T | null;
}

export interface PreferenceContributions {
  theme?: PreferenceChange<Preferences['theme']>;
  compact?: PreferenceChange<boolean>;
  autoFilter?: PreferenceChange<boolean>;
}

export interface Contributions {
  accounts: Record<string, AccountChange>;
  preferences: PreferenceContributions;
}

type PreferenceField = keyof Preferences;
type PreferenceValue = Preferences[PreferenceField];
type AnyPreferenceChange = { clock: number; value: PreferenceValue | null };

const preferenceFields = ['theme', 'compact', 'autoFilter'] as const;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value) as unknown;
  return proto === Object.prototype || proto === null;
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Reflect.ownKeys(value);
  if (actual.length !== keys.length) return false;
  for (const key of keys) if (!Object.hasOwn(value, key)) return false;
  return actual.every((key) => typeof key === 'string' && keys.includes(key));
}

function validDevice(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 512 &&
    !/[\u0000-\u001f\u007f]/.test(value);
}

function validClock(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1;
}

function checkClock(value: unknown, label: string): number {
  if (!validClock(value)) throw new Error(`${label}逻辑时钟无效。`);
  return value;
}

function validateEntryDevice(value: unknown, label: string): string {
  if (!validDevice(value)) throw new Error(`${label}无效。`);
  return value;
}

export function parseContributions(value: unknown): Contributions {
  if (!isPlainObject(value) || !hasExactKeys(value, ['accounts', 'preferences'])) {
    throw new Error('同步贡献数据格式无效。');
  }
  if (!isPlainObject(value.accounts)) throw new Error('同步密钥贡献格式无效。');
  const rawAccounts = value.accounts;
  const accounts: Record<string, AccountChange> = {};
  for (const key of Reflect.ownKeys(rawAccounts)) {
    if (typeof key !== 'string' || !uuidPattern.test(key)) throw new Error('同步密钥贡献标识无效。');
    const raw = rawAccounts[key];
    if (!isPlainObject(raw) || !hasExactKeys(raw, ['clock', 'account', 'origin', 'created'])) {
      throw new Error('同步密钥贡献格式无效。');
    }
    const clock = checkClock(raw.clock, '同步密钥贡献');
    const created = checkClock(raw.created, '同步密钥原始');
    const origin = validateEntryDevice(raw.origin, '同步密钥来源设备标识');
    let account: Account | null;
    if (raw.account === null) {
      account = null;
    } else {
      account = validateAccount(raw.account);
      if (account.id !== key) throw new Error('同步密钥贡献标识与密钥数据不一致。');
    }
    accounts[key] = { clock, account, origin, created };
  }
  if (!isPlainObject(value.preferences)) throw new Error('同步偏好贡献格式无效。');
  const rawPreferences = value.preferences;
  const preferences: PreferenceContributions = {};
  for (const key of Reflect.ownKeys(rawPreferences)) {
    if (typeof key !== 'string' || !(preferenceFields as readonly string[]).includes(key)) {
      throw new Error('同步偏好贡献字段无效。');
    }
    const raw = rawPreferences[key];
    if (!isPlainObject(raw) || !hasExactKeys(raw, ['clock', 'value'])) {
      throw new Error('同步偏好贡献格式无效。');
    }
    const clock = checkClock(raw.clock, '同步偏好贡献');
    if (key === 'theme') {
      const current = raw.value;
      if (current !== null && current !== 'system' && current !== 'light' && current !== 'dark') {
        throw new Error('同步主题偏好无效。');
      }
      preferences.theme = { clock, value: current as Preferences['theme'] | null };
    } else {
      const current = raw.value;
      if (current !== null && typeof current !== 'boolean') {
        throw new Error('同步布局或筛选偏好无效。');
      }
      if (key === 'compact') preferences.compact = { clock, value: current as boolean | null };
      else preferences.autoFilter = { clock, value: current as boolean | null };
    }
  }
  return { accounts, preferences };
}

function parseSnapshot(value: unknown, label: string): Snapshot {
  if (!isPlainObject(value)) throw new Error(`${label}数据格式无效。`);
  const accounts = validateAccounts(value.accounts);
  const preferences = validatePreferences(value.preferences);
  return { accounts, preferences };
}

function sameDomains(left: Account['domains'], right: Account['domains']): boolean {
  const a = left ?? [];
  const b = right ?? [];
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function sameAccount(left: Account, right: Account): boolean {
  return left.id === right.id && left.issuer === right.issuer && left.label === right.label &&
    left.secret === right.secret && left.algorithm === right.algorithm &&
    left.digits === right.digits && left.period === right.period && sameDomains(left.domains, right.domains);
}

function accountIdentity(account: Account): string {
  return `${account.secret}:${account.algorithm}:${account.digits}:${account.period}`;
}

function compareStrings(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

// Larger logical clock wins; equal clocks are ordered by the lexicographically larger device id.
function newer(clock: number, device: string, otherClock: number, otherDevice: string): boolean {
  return clock !== otherClock ? clock > otherClock : compareStrings(device, otherDevice) > 0;
}

function getPreference(
  source: PreferenceContributions | undefined,
  field: PreferenceField,
): AnyPreferenceChange | undefined {
  return source?.[field] as AnyPreferenceChange | undefined;
}

function putPreference(
  target: PreferenceContributions,
  field: PreferenceField,
  change: AnyPreferenceChange,
): void {
  if (field === 'theme') target.theme = change as PreferenceChange<Preferences['theme']>;
  else if (field === 'compact') target.compact = change as PreferenceChange<boolean>;
  else target.autoFilter = change as PreferenceChange<boolean>;
}

function preferenceValue(
  field: PreferenceField,
  change: AnyPreferenceChange | undefined,
  fallback: PreferenceValue,
): PreferenceValue {
  if (!change) return fallback;
  if (change.value === null) return DEFAULT_PREFERENCES[field];
  return change.value;
}

function maxClock(documents: Map<string, Contributions>): number {
  let max = 0;
  for (const document of documents.values()) {
    for (const change of Object.values(document.accounts)) if (change.clock > max) max = change.clock;
    for (const field of preferenceFields) {
      const change = getPreference(document.preferences, field);
      if (change && change.clock > max) max = change.clock;
    }
  }
  return max;
}

interface ResolvedAccount {
  id: string;
  account: Account;
  clock: number;
  device: string;
  origin: string;
  created: number;
}

export function mergeSync(
  device: string,
  current: Snapshot,
  previous: Snapshot | null,
  contributions: Map<string, Contributions>,
): { snapshot: Snapshot; own: Contributions } {
  if (!validDevice(device)) throw new Error('同步设备标识无效。');
  if (!(contributions instanceof Map)) throw new Error('同步贡献集合无效。');
  const currentSnapshot = parseSnapshot(current, '当前快照');
  const previousSnapshot = previous === null ? null : parseSnapshot(previous, '上次快照');
  const documents = new Map<string, Contributions>();
  for (const [key, value] of contributions) {
    if (!validDevice(key)) throw new Error('同步贡献设备标识无效。');
    documents.set(key, parseContributions(value));
  }
  const ownPrior = documents.get(device);
  const maxSeen = maxClock(documents);
  let nextValue: number | null = null;
  const next = (): number => {
    if (nextValue === null) {
      if (maxSeen >= Number.MAX_SAFE_INTEGER) throw new Error('同步逻辑时钟已耗尽，未覆盖任何数据。');
      nextValue = maxSeen + 1;
    }
    return nextValue;
  };
  const joinClock = ownPrior ? next() : 1;

  const ownAccounts: Record<string, AccountChange> = { ...(ownPrior?.accounts ?? {}) };
  const ownPreferences: PreferenceContributions = { ...(ownPrior?.preferences ?? {}) };

  const currentAccounts = new Map(currentSnapshot.accounts.map((account) => [account.id, account]));
  const previousAccounts = previousSnapshot
    ? new Map(previousSnapshot.accounts.map((account) => [account.id, account])) : null;

  const lookupMeta = (id: string): { origin: string; created: number } | null => {
    let best: { clock: number; device: string; origin: string; created: number } | null = null;
    for (const [key, document] of documents) {
      const entry = document.accounts[id];
      if (!entry) continue;
      if (!best || newer(entry.clock, key, best.clock, best.device)) {
        best = { clock: entry.clock, device: key, origin: entry.origin, created: entry.created };
      }
    }
    return best ? { origin: best.origin, created: best.created } : null;
  };

  for (const account of currentSnapshot.accounts) {
    const prior = ownAccounts[account.id];
    if (previousSnapshot === null) {
      if (prior && prior.account !== null && sameAccount(prior.account, account)) continue;
      const meta = prior ?? lookupMeta(account.id);
      const clock = prior ? next() : joinClock;
      ownAccounts[account.id] = {
        clock,
        account,
        origin: meta?.origin ?? device,
        created: meta?.created ?? clock,
      };
      continue;
    }
    const old = previousAccounts!.get(account.id);
    if (old && sameAccount(old, account)) continue;
    const meta = prior ?? lookupMeta(account.id);
    const clock = next();
    ownAccounts[account.id] = {
      clock,
      account,
      origin: meta?.origin ?? device,
      created: meta?.created ?? clock,
    };
  }

  if (previousSnapshot !== null) {
    for (const old of previousSnapshot.accounts) {
      if (currentAccounts.has(old.id)) continue;
      const meta = lookupMeta(old.id);
      const clock = next();
      ownAccounts[old.id] = {
        clock,
        account: null,
        origin: meta?.origin ?? device,
        created: meta?.created ?? clock,
      };
    }
  }

  for (const field of preferenceFields) {
    const prior = getPreference(ownPreferences, field);
    const currentValue = currentSnapshot.preferences[field];
    if (previousSnapshot !== null) {
      if (currentValue === previousSnapshot.preferences[field]) continue;
      putPreference(ownPreferences, field, {
        clock: next(),
        value: currentValue === DEFAULT_PREFERENCES[field] ? null : currentValue,
      });
      continue;
    }
    if (prior) {
      const priorValue = prior.value === null ? DEFAULT_PREFERENCES[field] : prior.value;
      if (priorValue === currentValue) continue;
      putPreference(ownPreferences, field, {
        clock: next(),
        value: currentValue === DEFAULT_PREFERENCES[field] ? null : currentValue,
      });
    } else if (currentValue !== DEFAULT_PREFERENCES[field]) {
      putPreference(ownPreferences, field, { clock: joinClock, value: currentValue });
    }
  }

  const own: Contributions = { accounts: ownAccounts, preferences: ownPreferences };
  const allDocuments = new Map(documents);
  allDocuments.set(device, own);

  const entriesById = new Map<string, Array<{ device: string; change: AccountChange }>>();
  const addEntry = (id: string, source: string, change: AccountChange): void => {
    const entries = entriesById.get(id);
    if (entries) entries.push({ device: source, change });
    else entriesById.set(id, [{ device: source, change }]);
  };
  for (const [source, document] of allDocuments) {
    for (const [id, change] of Object.entries(document.accounts)) addEntry(id, source, change);
  }
  for (const account of currentSnapshot.accounts) {
    if (!entriesById.has(account.id)) {
      addEntry(account.id, '', { clock: 0, account, origin: device, created: 1 });
    }
  }

  for (const [id, entries] of entriesById) {
    let identity: string | null = null;
    for (const entry of entries) {
      if (entry.change.account === null) continue;
      const key = accountIdentity(entry.change.account);
      if (identity === null) identity = key;
      else if (identity !== key) {
        throw new Error('同步数据包含相同标识但不同密钥内容的条目，未覆盖任何数据。');
      }
    }
    if (entries.some((entry) => entry.change.account !== null && entry.change.account.id !== id)) {
      throw new Error('同步密钥贡献标识与密钥数据不一致。');
    }
  }

  const active = new Map<string, ResolvedAccount>();
  for (const [id, entries] of entriesById) {
    let winner: { device: string; change: AccountChange } | null = null;
    for (const entry of entries) {
      if (!winner || newer(entry.change.clock, entry.device, winner.change.clock, winner.device)) {
        winner = entry;
      }
    }
    if (!winner) continue;
    const winnerAccount = winner.change.account;
    if (winnerAccount === null) continue;
    active.set(id, {
      id,
      account: winnerAccount,
      clock: winner.change.clock,
      device: winner.device,
      origin: winner.change.origin,
      created: winner.change.created,
    });
  }

  const groups = new Map<string, [ResolvedAccount, ...ResolvedAccount[]]>();
  for (const account of active.values()) {
    const key = accountIdentity(account.account);
    const group = groups.get(key);
    if (group) group.push(account);
    else groups.set(key, [account]);
  }
  const kept = new Map<string, ResolvedAccount>();
  const keep = (account: ResolvedAccount): void => {
    kept.set(account.id, account);
  };
  const suppress = (account: ResolvedAccount): void => {
    const clock = next();
    ownAccounts[account.id] = {
      clock,
      account: null,
      origin: account.origin,
      created: account.created,
    };
  };
  for (const group of groups.values()) {
    if (group.length === 1) {
      keep(group[0]);
      continue;
    }
    const originCounts = new Map<string, number>();
    for (const account of group) {
      originCounts.set(account.origin, (originCounts.get(account.origin) ?? 0) + 1);
    }
    const hasPreexistingDuplicates = [...originCounts.values()].some((count) => count > 1);
    if (hasPreexistingDuplicates) {
      // Never erase duplicates that already existed together on one device.
      for (const account of group) {
        if ((originCounts.get(account.origin) ?? 0) > 1) keep(account);
        else suppress(account);
      }
      continue;
    }
    group.sort((left, right) => {
      if (left.created !== right.created) return left.created - right.created;
      const byOrigin = compareStrings(left.origin, right.origin);
      if (byOrigin !== 0) return byOrigin;
      return compareStrings(left.id, right.id);
    });
    keep(group[0]);
    for (const account of group) if (account !== group[0]) suppress(account);
  }

  const accountsOut: Account[] = [];
  const placed = new Set<string>();
  const place = (id: string): void => {
    const account = kept.get(id);
    if (!account || placed.has(id)) return;
    placed.add(id);
    accountsOut.push(account.account);
  };
  for (const account of currentSnapshot.accounts) place(account.id);
  if (previousSnapshot) for (const account of previousSnapshot.accounts) place(account.id);
  const appended = [...kept.values()].filter((account) => !placed.has(account.id))
    .sort((left, right) => compareStrings(left.id, right.id));
  for (const account of appended) {
    placed.add(account.id);
    accountsOut.push(account.account);
  }

  const resolvedPreferences = { theme: 'system', compact: false, autoFilter: true } as Preferences;
  for (const field of preferenceFields) {
    let best: { device: string; change: AnyPreferenceChange } | null = null;
    for (const [source, document] of allDocuments) {
      const change = getPreference(document.preferences, field);
      if (!change) continue;
      if (!best || newer(change.clock, source, best.change.clock, best.device)) {
        best = { device: source, change };
      }
    }
    const value = preferenceValue(field, best?.change, currentSnapshot.preferences[field]);
    if (field === 'theme') resolvedPreferences.theme = value as Preferences['theme'];
    else if (field === 'compact') resolvedPreferences.compact = value as boolean;
    else resolvedPreferences.autoFilter = value as boolean;
  }

  const snapshot: Snapshot = {
    accounts: accountsOut,
    preferences: validatePreferences(resolvedPreferences),
  };
  return { snapshot, own };
}
