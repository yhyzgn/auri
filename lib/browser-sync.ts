import { browser } from 'wxt/browser';
import { openDatabase, readVault, commitSync } from './storage';
import { readPreferences, type Preferences } from './preferences';
import { seal, unseal, type Sealed } from './local-crypto';
import { createIdentity, readLegacyKeys, type Identity } from './sync-keys';
import { mergeSync, type Snapshot, type Contributions } from './sync-merge';
import { splitPacket, readPacket, readLegacyPacket, decodeLegacyPacket, checkCapacity, encodePacket, decodePacket, type Packet } from './sync-packet';
import type { SyncStatus } from './sync-client';

interface State {
  identity: Identity;
  previous?: Sealed;
  packets: Map<string, Packet>;
  legacyPackets: Map<string, Packet>;
}

async function readState(): Promise<State | undefined> {
  const db = await openDatabase();
  const request = db.transaction('vault').objectStore('vault').get('browser-sync');
  db.close();
  const raw = await new Promise<(Omit<State, 'legacyPackets'> & { cache?: Sealed }) | undefined>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  if (!raw) return;
  if (raw.cache) {
    const cache = JSON.parse(await unseal(raw.cache, `auri:sync-cache:${raw.identity.id}`));
    return { identity: raw.identity, previous: raw.previous,
      packets: new Map(cache.packets), legacyPackets: new Map(cache.legacyPackets) };
  }
  return { identity: raw.identity, previous: raw.previous,
    packets: new Map(), legacyPackets: raw.packets };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const isDeviceId = (id: string) => /^[A-Za-z0-9_-]{87}$/.test(id);

async function persist(expected: { expectedRevision: string | null; expectedPreferences: Preferences }, preferences: Preferences, state: State, accounts?: Snapshot['accounts']) {
  const cache = await seal(JSON.stringify({ packets: [...state.packets], legacyPackets: [...state.legacyPackets] }), `auri:sync-cache:${state.identity.id}`);
  // CryptoKey and ArrayBuffer must be cloned by IndexedDB, never serialized as JSON.
  await commitSync({ ...expected, preferences, accounts, state: { identity: state.identity, previous: state.previous, cache } });
}

async function publish(cloud: Record<string, unknown>, changes: Record<string, unknown>) {
  if (!Object.keys(changes).length) return;
  checkCapacity(cloud, changes);
  await browser.storage.sync.set(changes);
}

function receive(packets: Map<string, Packet>, peer: string, packet: Packet) {
  const previous = packets.get(peer);
  if (!previous || packet.version > previous.version) packets.set(peer, packet);
  else if (packet.version === previous.version && packet.text !== previous.text) throw new Error('同一版本的同步内容不一致。');
}

// A worker serializes passes; the vault revision protects concurrent edits in the popup.
export async function synchronize(status: SyncStatus): Promise<void> {
  const cloud = await browser.storage.sync.get(null);
  const directIds = [...new Set(Object.keys(cloud).filter(key => key.startsWith('as:')).map(key => key.slice(3, key.lastIndexOf(':'))))];
  const legacyIds = [...new Set(Object.keys(cloud).filter(key => key.startsWith('ad:')).map(key => key.slice(3, key.lastIndexOf(':'))))];
  if ([...directIds, ...legacyIds].some(id => !isDeviceId(id))) throw new Error('同步设备标识无效。');
  const [vault, preferences, saved] = await Promise.all([readVault(), readPreferences(), readState()]);
  if (status.mode === 'auto') {
    if (vault || saved) { status.mode = 'off'; return; }
    if (!directIds.length) {
      if (legacyIds.length) status.state = 'legacy';
      return;
    }
    status.mode = 'on';
  }
  if (vault && 'envelope' in vault) { status.state = 'legacy'; return; }
  const current: Snapshot = { accounts: vault?.accounts ?? [], preferences };
  const local: State = saved ?? { identity: await createIdentity(), packets: new Map(), legacyPackets: new Map() };
  const id = local.identity.id;
  const expected = { expectedRevision: vault?.revision ?? null, expectedPreferences: preferences };
  if ((local.packets.has(id) && !directIds.includes(id)) ||
      (local.legacyPackets.has(id) && !directIds.includes(id) && !Object.hasOwn(cloud, `ak:${id}`))) {
    status.state = 'missing';
    return;
  }

  const packets = new Map(local.packets);
  const incoming = new Map<string, Contributions>();
  for (const peer of directIds) {
    let packet: Packet | null;
    try { packet = readPacket(cloud, peer); }
    catch (error) {
      if (error instanceof Error && error.message.includes('不完整')) { status.state = 'waiting'; return; }
      throw error;
    }
    if (packet) {
      const contents = decodePacket(packet);
      receive(packets, peer, packet);
      if (packets.get(peer) === packet) incoming.set(peer, contents);
    }
  }
  for (const [peer, packet] of packets) if (!incoming.has(peer)) incoming.set(peer, decodePacket(packet));

  const legacyPackets = new Map(local.legacyPackets);
  const legacyKeys = legacyIds.length || legacyPackets.size ? await readLegacyKeys(local.identity) : new Map<string, CryptoKey>();
  let legacy = false;
  for (const peer of legacyIds) {
    if (packets.has(peer)) continue;
    if (!legacyKeys.has(peer)) { legacy = true; continue; }
    let packet: Packet | null;
    try { packet = readLegacyPacket(cloud, peer); }
    catch { legacy = true; continue; }
    if (packet) receive(legacyPackets, peer, packet);
  }
  for (const [peer, packet] of legacyPackets) {
    if (packets.has(peer)) continue;
    const key = legacyKeys.get(peer);
    if (!key) throw new Error('无法解密已有的旧版同步记录。');
    incoming.set(peer, await decodeLegacyPacket(peer, key, packet));
  }
  if (legacy && !current.accounts.length && !incoming.size) { status.state = 'legacy'; return; }

  const context = `auri:baseline:${id}`;
  const previous: Snapshot | null = local.previous ? JSON.parse(await unseal(local.previous, context)) : null;
  const { snapshot, own } = mergeSync(id, current, previous, incoming);
  let packet = packets.get(id);
  if (!packet || !same(incoming.get(id), own)) {
    packet = encodePacket((packet?.version ?? 0) + 1, own);
    packets.set(id, packet);
  }
  const parts = splitPacket(id, packet);
  const changes = Object.fromEntries(Object.entries(parts).filter(([name, value]) => !same(cloud[name], value)));
  checkCapacity(cloud, changes);
  // Save the identity before the first upload so a restart cannot invent another owner.
  if (!saved) await persist(expected, preferences, local);
  // Establish the cloud record before caching it; failed first uploads remain retryable.
  if (!local.packets.has(id) && !directIds.includes(id)) {
    await publish(cloud, changes);
    Object.assign(cloud, changes);
    for (const name of Object.keys(changes)) delete changes[name];
  }
  const accountsChanged = !same(current.accounts, snapshot.accounts);
  const preferencesChanged = !same(preferences, snapshot.preferences);
  if (!saved || accountsChanged || preferencesChanged || !same(previous, snapshot) ||
      !same([...local.packets], [...packets]) || !same([...local.legacyPackets], [...legacyPackets])) {
    await persist(expected, snapshot.preferences, {
      identity: local.identity, packets, legacyPackets, previous: await seal(JSON.stringify(snapshot), context),
    }, accountsChanged ? snapshot.accounts : undefined);
    if (accountsChanged || preferencesChanged) status.revision = crypto.randomUUID();
  }
  await publish(cloud, changes);
  const obsolete = Object.keys(cloud).filter(key => key.startsWith(`as:${id}:`) && !Object.hasOwn(parts, key));
  if (obsolete.length) await browser.storage.sync.remove(obsolete);
  status.state = legacy ? 'legacy' : 'ready';
}
