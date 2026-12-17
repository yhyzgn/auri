import { browser } from 'wxt/browser';
import { openDatabase, readVault, commitSync } from './storage';
import { readPreferences } from './preferences';
import { seal, unseal, type Sealed } from './local-crypto';
import { createIdentity, exchange, type Identity } from './sync-keys';
import { mergeSync, type Snapshot, type Contributions } from './sync-merge';
import { splitPacket, readPacket, checkCapacity, encodePacket, decodePacket, type Packet } from './sync-packet';
import type { SyncStatus } from './sync-client';

interface State {
  identity: Identity;
  previous?: Sealed;
  packets: Map<string, Packet>;
}

async function readState(): Promise<State | undefined> {
  const db = await openDatabase();
  const request = db.transaction('vault').objectStore('vault').get('browser-sync');
  db.close();
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

async function publish(cloud: Record<string, unknown>, changes: Record<string, unknown>) {
  if (!Object.keys(changes).length) return;
  checkCapacity(cloud, changes);
  await browser.storage.sync.set(changes);
}

// One worker serializes sync passes. Concurrent UI writes are guarded by the vault revision.
export async function synchronize(status: SyncStatus): Promise<void> {
  const cloud = await browser.storage.sync.get(null);
  const peers = Object.keys(cloud).filter(k => k.startsWith('ak:')).map(k => k.slice(3));
  if (status.mode === 'auto' && !peers.length) return;
  const [vault, preferences, saved] = await Promise.all([readVault(), readPreferences(), readState()]);
  if (status.mode === 'auto') {
    if (vault || saved) {
      status.mode = 'off';
      return;
    }
    status.mode = 'on';
  }
  if (vault && 'envelope' in vault) throw new Error('旧密钥需要先手动恢复。');
  const current: Snapshot = { accounts: vault?.accounts ?? [], preferences };
  const local: State = saved ?? { identity: await createIdentity(), packets: new Map() };
  const id = local.identity.id;
  const expected = { expectedRevision: vault?.revision ?? null, expectedPreferences: preferences };
  // Never silently move an existing keyring to a cleared or different account.
  if (saved?.packets.has(id) && !peers.includes(id)) {
    status.state = 'missing';
    return;
  }
  const { identity, keys, changes } = await exchange(local.identity, cloud);
  const state = { ...local, identity };
  if (!saved || identity !== local.identity || !peers.includes(id)) {
    // Keep private keys durable even if the popup closes or delivery is interrupted.
    await commitSync({ ...expected, preferences, state });
  }
  if (!peers.includes(id)) {
    await publish(cloud, changes);
    Object.assign(cloud, changes);
    for (const key of Object.keys(changes)) delete changes[key];
  }
  const incoming = new Map<string, Contributions>();
  const packets = new Map(state.packets);
  let waiting = false;
  for (const peer of peers) {
    if (peer === id) continue;
    const packet = readPacket(cloud, peer);
    if (!packet) continue;
    if (!keys.has(peer)) {
      waiting = true;
      continue;
    }
    const last = packets.get(peer);
    if (!last || packet.version > last.version) packets.set(peer, packet);
    else if (packet.version === last.version && packet.text !== last.text) throw new Error('同一版本的同步内容不一致。');
  }
  if (waiting) {
    await publish(cloud, changes);
    status.state = 'waiting';
    return;
  }
  for (const [peer, packet] of packets) {
    const key = keys.get(peer);
    if (!key) throw new Error('无法解密已关联设备的数据。');
    incoming.set(peer, await decodePacket(peer, key, packet));
  }
  const context = `auri:baseline:${id}`;
  const previous: Snapshot | null = state.previous ? JSON.parse(await unseal(state.previous, context)) : null;
  const { snapshot, own } = mergeSync(id, current, previous, incoming);
  let packet = packets.get(id);
  if (!packet || !same(incoming.get(id), own)) {
    packet = await encodePacket(id, keys.get(id)!, (packet?.version ?? 0) + 1, own);
    packets.set(id, packet);
  }
  const parts = splitPacket(id, packet);
  const obsolete = Object.keys(cloud).filter(k => k.startsWith(`ad:${id}:`) && !Object.hasOwn(parts, k));
  for (const [name, value] of Object.entries(parts)) {
    if (!same(cloud[name], value)) changes[name] = value;
  }
  checkCapacity(cloud, changes);
  const accountsChanged = !same(current.accounts, snapshot.accounts);
  const applied = accountsChanged || !same(preferences, snapshot.preferences);
  if (applied || !same(previous, snapshot) || [...packets].some(([peer, p]) => p !== state.packets.get(peer))) {
    const baseline = await seal(JSON.stringify(snapshot), context);
    await commitSync({ ...expected, preferences: snapshot.preferences,
      accounts: accountsChanged ? snapshot.accounts : undefined, state: { identity, packets, previous: baseline } });
    if (applied) status.revision = crypto.randomUUID();
  }
  await publish(cloud, changes);
  if (obsolete.length) await browser.storage.sync.remove(obsolete);
  status.state = 'ready';
}
