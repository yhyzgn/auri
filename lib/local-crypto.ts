export interface Sealed {
  key: CryptoKey;
  iv: Uint8Array<ArrayBuffer>;
  data: ArrayBuffer;
}

const encoder = new TextEncoder();

// IndexedDB clones the non-exportable key and ciphertext in the same transaction.
export async function seal(text: string, context: string): Promise<Sealed> {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(context) }, key, encoder.encode(text));
  return { key, iv, data };
}

export class InvalidSealed extends Error {}

export function isSealed(value: unknown): value is Sealed {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 3) return false;
  const { key, iv, data } = value as Partial<Sealed>;
  return key instanceof CryptoKey && !key.extractable && key.algorithm.name === 'AES-GCM' &&
    (key.algorithm as AesKeyAlgorithm).length === 256 && key.usages.includes('decrypt') &&
    iv instanceof Uint8Array && iv.length === 12 && data instanceof ArrayBuffer &&
    data.byteLength >= 16 && data.byteLength <= 1024 * 1024 + 16;
}

export async function unseal(value: Sealed, context: string): Promise<string> {
  if (!isSealed(value)) throw new InvalidSealed();
  const { key, iv, data } = value;
  try {
    const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(context) }, key, data);
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch (error) {
    if (error instanceof Error && error.name === 'OperationError') throw new InvalidSealed();
    throw error;
  }
}
