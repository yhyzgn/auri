import { parseContributions, type Contributions } from './sync-merge';

// Direct browser-sync records are intentionally readable. Browser account/service
// protection is the boundary; Auri's local vault and manual backups remain encrypted.
export interface Packet {
  version: number;
  text: string;
}

const encoder = new TextEncoder();
export const chunkSize = 7600; // Keep the framed item below the browser's 8 KiB limit.
export const maxBytes = 102400;
const prefix = (id: string) => `as:${id}:`;

export class SyncCapacityError extends Error {
  constructor(message = '同步空间不足。') {
    super(message);
    this.name = 'SyncCapacityError';
  }
}

export function encodePacket(version: number, changes: Contributions): Packet {
  if (!Number.isSafeInteger(version) || version < 1) throw new Error('无效的同步版本。');
  const parsed = parseContributions(changes);
  const text = JSON.stringify(parsed);
  if (encoder.encode(text).byteLength > maxBytes) throw new SyncCapacityError();
  return { version, text };
}

export function decodePacket(packet: Packet): Contributions {
  if (!packet || typeof packet !== 'object' || !Number.isSafeInteger(packet.version) || packet.version < 1 ||
      typeof packet.text !== 'string' || encoder.encode(packet.text).byteLength > maxBytes) {
    throw new Error('同步数据无效。');
  }
  try {
    return parseContributions(JSON.parse(packet.text));
  } catch (error) {
    if (error instanceof SyncCapacityError) throw error;
    throw new Error('同步数据格式无效。', { cause: error });
  }
}

const legacyPrefix = (id: string) => `ad:${id}:`;
const legacyHeader = (id: string, version: number) => encoder.encode(`auri:sync:v1:${id}:${version}`);

export function readLegacyPacket(cloud: Record<string, unknown>, id: string): Packet | null {
  const start = legacyPrefix(id);
  const values = Object.entries(cloud).filter(([key]) => key.startsWith(start));
  if (!values.length) return null;
  const first = values.find(([key]) => key === `${start}0`)?.[1];
  if (!Array.isArray(first) || first.length !== 3) throw new Error('旧版同步记录无效。');
  const [version, count] = first;
  if (!Number.isSafeInteger(version) || version < 1 || !Number.isSafeInteger(count) || count < 1 || count > Math.ceil(maxBytes / chunkSize)) {
    throw new Error('旧版同步版本无效。');
  }
  const chunks = new Array<string | undefined>(count);
  for (const [key, value] of values) {
    const suffix = key.slice(start.length);
    if (!/^(0|[1-9]\d*)$/.test(suffix)) throw new Error('旧版同步索引无效。');

    const index = Number(suffix);
    if (index >= count || chunks[index] !== undefined || !Array.isArray(value) || value.length !== 3 ||
        value[0] !== version || value[1] !== count || typeof value[2] !== 'string' ||
        encoder.encode(value[2]).byteLength > chunkSize) throw new Error('旧版同步数据不完整。');
    chunks[index] = value[2];
  }
  if (chunks.includes(undefined)) throw new Error('旧版同步数据不完整。');
  return { version, text: chunks.join('') };
}

export async function decodeLegacyPacket(id: string, key: CryptoKey, packet: Packet): Promise<Contributions> {
  try {
    const bytes = Uint8Array.from(atob(packet.text), character => character.charCodeAt(0));
    if (bytes.length < 29 || bytes.length > maxBytes) throw new Error('旧版同步数据无效。');
    const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', additionalData: legacyHeader(id, packet.version), iv: bytes.subarray(0, 12) }, key, bytes.subarray(12));
    const reader = new Blob([decrypted]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let size = 0;
    let text = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if ((size += value.length) > 2 * 1024 * 1024) { await reader.cancel(); throw new SyncCapacityError(); }
      text += decoder.decode(value, { stream: true });
    }
    return parseContributions(JSON.parse(text + decoder.decode()));
  } catch (error) {
    if (error instanceof SyncCapacityError) throw error;
    throw new Error('旧版同步数据无法验证。', { cause: error });
  }
}

function chunks(text: string): string[] {
  const output: string[] = [];
  let part = '';
  let bytes = 0;
  for (const character of text) {
    // The browser measures the JSON-encoded item, including escaped quotes and backslashes.
    const code = character.codePointAt(0)!;
    const size = code < 32 ? ('\b\f\n\r\t'.includes(character) ? 2 : 6)
      : code === 34 || code === 92 ? 2 : code < 128 ? 1 : code < 2048 ? 2 : code < 65536 ? 3 : 4;
    if (part && bytes + size > chunkSize) {
      output.push(part);
      part = '';
      bytes = 0;
    }
    part += character;
    bytes += size;
  }
  if (part || !output.length) output.push(part);
  return output;
}

export function splitPacket(id: string, packet: Packet): Record<string, unknown> {
  const parts: Record<string, unknown> = {};
  const values = chunks(packet.text);
  for (let i = 0; i < values.length; i++) parts[prefix(id) + i] = [packet.version, values.length, values[i]];
  return parts;
}

function packetKeys(cloud: Record<string, unknown>, id: string): Array<[number, unknown]> {
  const start = prefix(id);
  const found: Array<[number, unknown]> = [];
  for (const [key, value] of Object.entries(cloud)) {
    if (!key.startsWith(start)) continue;
    const suffix = key.slice(start.length);
    if (!/^(0|[1-9]\d*)$/.test(suffix)) throw new Error('无效的同步记录。');
    found.push([Number(suffix), value]);
  }
  return found;
}

export function readPacket(cloud: Record<string, unknown>, id: string): Packet | null {
  const found = packetKeys(cloud, id);
  if (!found.length) return null;
  const first = found.find(([index]) => index === 0)?.[1];
  if (first === undefined) throw new Error('同步数据不完整。');
  if (!Array.isArray(first) || first.length !== 3) throw new Error('无效的同步记录。');

  const [version, count] = first;
  if (!Number.isSafeInteger(version) || version < 1 || !Number.isSafeInteger(count) || count < 1 || count > Math.ceil(maxBytes / chunkSize)) {
    throw new Error('无效的同步版本。');
  }
  const values = new Array<string | undefined>(count);
  for (const [index, raw] of found) {
    if (index >= count && Array.isArray(raw) && Number.isSafeInteger(raw[0]) && raw[0] < version) continue;
    if (index >= count) throw new Error('无效的同步索引。');
    if (values[index] !== undefined) throw new Error('重复的同步索引。');
    if (!Array.isArray(raw) || raw.length !== 3 || raw[0] !== version || raw[1] !== count || typeof raw[2] !== 'string' ||
        encoder.encode(raw[2]).byteLength > chunkSize) throw new Error('同步数据不完整。');
    values[index] = raw[2];
  }
  if (values.includes(undefined)) throw new Error('同步数据不完整。');
  const text = values.join('');
  if (encoder.encode(text).byteLength > maxBytes) throw new SyncCapacityError();
  return { version, text };
}

export function checkCapacity(cloud: Record<string, unknown>, changes: Record<string, unknown>) {
  const next = Object.entries({ ...cloud, ...changes });
  if (next.length > 512) throw new SyncCapacityError();
  let total = 0;
  for (const [name, value] of next) {
    const bytes = encoder.encode(name + JSON.stringify(value)).byteLength;
    if (bytes > 8192 || (total += bytes) > maxBytes) throw new SyncCapacityError();
  }
}

export function packetPrefix(id: string): string {
  return prefix(id);
}
