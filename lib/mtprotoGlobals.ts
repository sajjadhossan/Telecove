// ─── MTProto global প্রস্তুতি (noble/gramJS লোডের *আগে* চলতে হয়) ───
// এখানে third-party crypto import নেই — শুধু expo-crypto (native RNG)। noble/pbkdf2 পরে লোড হয়।
import { Buffer } from 'buffer';
import * as Crypto from 'expo-crypto';

const g = globalThis as any;

function define(name: string, value: any): boolean {
  try {
    g[name] = value;
    if (g[name] === value) return true;
  } catch {
    // read-only getter — defineProperty চেষ্টা
  }
  try {
    Object.defineProperty(g, name, { value, configurable: true, writable: true });
    return true;
  } catch {
    return false;
  }
}

function getRandomValues<T extends ArrayBufferView | null>(array: T): T {
  if (!array) return array;
  const view = new Uint8Array((array as any).buffer, (array as any).byteOffset, (array as any).byteLength);
  for (let off = 0; off < view.length; off += 1024) {
    const n = Math.min(1024, view.length - off);
    view.set(Crypto.getRandomBytes(n), off);
  }
  return array;
}

function install() {
  if (typeof g.Buffer === 'undefined') define('Buffer', Buffer);
  // GramJS-এর crypto কোড `self.crypto` পড়ে
  if (typeof g.self === 'undefined') define('self', g);
  // GramJS `typeof window !== 'undefined'` দেখে ব্রাউজার মোড (Telegram-এর web DC) বেছে নেয়
  if (typeof g.window === 'undefined') define('window', g);
  // GramJS মডিউল লোডের সময়ই window.location.protocol পড়ে — RN-এ location থাকে না
  if (g.window && !g.window.location) {
    try {
      g.window.location = { protocol: 'https:', hostname: 'localhost', href: 'https://localhost/' };
    } catch {
      // web-এ আসল location থাকে
    }
  }

  // @noble/hashes লোড হওয়ার আগেই crypto.getRandomValues থাকা দরকার (সেটা load-time-এ ধরে রাখে)
  if (typeof g.crypto?.getRandomValues !== 'function') {
    if (!g.crypto) {
      define('crypto', { getRandomValues });
    } else {
      try {
        g.crypto.getRandomValues = getRandomValues;
      } catch {
        define('crypto', { ...g.crypto, getRandomValues });
      }
    }
  }
}

install();
