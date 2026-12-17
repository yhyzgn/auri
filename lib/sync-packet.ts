import { base64 } from './remote-crypto';
import { parseContributions, type Contributions } from './sync-merge';

// A device owns one encrypted document. Independent offline writers never replace each other's keys.
export interface Packet {
  version: number;
  text: string;
}

const encoder = new TextEncoder();
const chunkSize = 7600; // Leave space within 8 KiB for the key and JSON framing.
const maxBytes = 102400;
const header = (id: string, version: number) => encoder.encode(`auri:sync:v1:${id}:${version}`);
export class SyncCapacityError extends Error {}

export async function encodePacket(id: string, key: CryptoKey, version: number, changes: Contributions): Promise<Packet> {
  const stream = new Blob([JSON.stringify(changes)]).stream().pipeThrough(new CompressionStream('gzip'));
  const compressed = await new Response(stream).arrayBuffer();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', additionalData: header(id, version), iv }, key, compressed);
  const text = base64(iv) + base64(new Uint8Array(encrypted));
  if (text.length > maxBytes) throw new SyncCapacityError();
  return { version, text };
}

export async function decodePacket(id: string, key: CryptoKey, packet: Packet): Promise<Contributions> {
  const bytes = Uint8Array.from(atob(packet.text), c => c.charCodeAt(0));
  const decrypted = await crypto.subtle.decrypt({
    name: 'AES-GCM', additionalData: header(id, packet.version), iv: bytes.subarray(0, 12),
  }, key, bytes.subarray(12));
  const reader = new Blob([decrypted]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let json = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((size += value.length) > 2 * 1024 * 1024) {
      await reader.cancel();
      throw new SyncCapacityError();
    }
    json += decoder.decode(value, { stream: true });
  }
  return parseContributions(JSON.parse(json + decoder.decode()));
}

const prefix = (id: string) => `ad:${id}:`;

export function splitPacket(id: string, packet: Packet): Record<string, unknown> {
  const parts: Record<string, unknown> = {};
  const count = Math.ceil(packet.text.length / chunkSize);
  for (let i = 0; i < count; i++) {
    parts[prefix(id) + i] = [packet.version, count, packet.text.slice(i * chunkSize, (i + 1) * chunkSize)];
  }
  return parts;
}

export function readPacket(cloud: Record<string, unknown>, id: string): Packet | null {
  const first = cloud[prefix(id) + 0];
  if (first === undefined) return null;
  if (!Array.isArray(first)) throw new Error('无效的同步记录。');
  const [version, count] = first;
  if (!Number.isSafeInteger(version) || version < 1 || !Number.isInteger(count) || count < 1 ||
      count > Math.ceil(maxBytes / chunkSize)) throw new Error('无效的同步版本。');
  let text = '';
  for (let i = 0; i < count; i++) {
    const chunk = cloud[prefix(id) + i];
    // Browser sync may deliver a multipart update in several separate events.
    if (!Array.isArray(chunk) || chunk[0] !== version || chunk[1] !== count ||
        typeof chunk[2] !== 'string' || chunk[2].length > chunkSize) throw new Error('同步数据不完整。');
    text += chunk[2];
  }
  return { version, text };
}

export function checkCapacity(cloud: Record<string, unknown>, changes: Record<string, unknown>) {
  const next = Object.entries({ ...cloud, ...changes });
  if (next.length > 512) throw new SyncCapacityError();
  let total = 0;
  for (const [name, value] of next) {
    const bytes = encoder.encode(name + JSON.stringify(value)).length;
    if (bytes > 8192 || (total += bytes) > maxBytes) throw new SyncCapacityError();
  }
}
