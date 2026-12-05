// ─── MTProto-র জন্য WebCrypto শিম (pure JS, কোনো native module নেই) ───
// GramJS ব্রাউজার মোডে `crypto.subtle` ব্যবহার করে (SHA-1, SHA-256, PBKDF2-HMAC-SHA512)।
// Hermes-এ WebCrypto নেই, তাই @noble/hashes দিয়ে হুবহু একই ফলাফল দেওয়া হয়।
import { sha1 } from '@noble/hashes/sha1';
import { sha256 } from '@noble/hashes/sha256';
import { sha512 } from '@noble/hashes/sha512';
import { pbkdf2 } from '@noble/hashes/pbkdf2';

export type RandomBytesFn = (byteCount: number) => Uint8Array;

const utf8 = (s: string): Uint8Array => {
  // TextEncoder Hermes-এ নাও থাকতে পারে — ছোট inline UTF-8 encoder
  const out: number[] = [];
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      const d = s.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) {
        c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00);
        i++;
      }
    }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return new Uint8Array(out);
};

export const toBytes = (d: any): Uint8Array => {
  if (d instanceof Uint8Array) return d;
  if (d instanceof ArrayBuffer) return new Uint8Array(d);
  if (ArrayBuffer.isView(d as any)) return new Uint8Array((d as any).buffer, (d as any).byteOffset, (d as any).byteLength);
  if (typeof d === 'string') return utf8(d);
  return new Uint8Array(d);
};

const toArrayBuffer = (u: Uint8Array): ArrayBuffer =>
  u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;

/** WebCrypto-র ঠিক যতটুকু GramJS দরকার, ততটুকুই */
export function createSubtle() {
  return {
    async digest(algorithm: string | { name?: string }, data: any): Promise<ArrayBuffer> {
      const alg = String(typeof algorithm === 'string' ? algorithm : algorithm?.name || '').toUpperCase();
      const bytes = toBytes(data);
      if (alg === 'SHA-1') return toArrayBuffer(sha1(bytes));
      if (alg === 'SHA-256') return toArrayBuffer(sha256(bytes));
      throw new Error(`subtle.digest সমর্থিত নয়: ${alg}`);
    },
    async importKey(_format: string, key: any, _alg?: any, _extractable?: any, _usage?: any): Promise<any> {
      return { type: 'raw', raw: toBytes(key) };
    },
    async deriveBits(algorithm: any, baseKey: any, length: number): Promise<ArrayBuffer> {
      const hash = String(algorithm?.hash || 'SHA-512').toUpperCase();
      if (hash !== 'SHA-512') throw new Error(`subtle.deriveBits সমর্থিত নয়: ${hash}`);
      const raw = baseKey?.raw ?? baseKey?.key ?? baseKey;
      const out = pbkdf2(sha512, toBytes(raw), toBytes(algorithm?.salt), {
        c: Number(algorithm?.iterations || 100000),
        dkLen: Math.max(1, Math.ceil(Number(length) / 8)),
      });
      return toArrayBuffer(out);
    },
  };
}

/** crypto.getRandomValues — native RNG ব্যবহার করে (না থাকলে ব্যর্থ হয়, Math.random নয়) */
export function makeGetRandomValues(random: RandomBytesFn) {
  return function getRandomValues<T extends ArrayBufferView | null>(array: T): T {
    if (!array) return array;
    const view = new Uint8Array((array as any).buffer, (array as any).byteOffset, (array as any).byteLength);
    for (let off = 0; off < view.length; off += 1024) {
      const chunk = random(Math.min(1024, view.length - off));
      view.set(chunk.subarray(0, Math.min(1024, view.length - off)), off);
    }
    return array;
  };
}
