// ─── MTProto রানটাইম: RN/Hermes-এ GramJS চালানোর প্রয়োজনীয় global সেটআপ ───
// এই মডিউলটি `telegram` ইমপোর্টের *আগে* লোড হতে হবে (lib/mtprotoDirect.ts-এর প্রথম import)।
import { Buffer } from 'buffer';
import * as Crypto from 'expo-crypto';
import { createSubtle, makeGetRandomValues } from './mtprotoWebcrypto';
import { MtWebSocket } from './mtprotoSocket';

const g = globalThis as any;

function define(name: string, value: any): boolean {
  try {
    g[name] = value;
    if (g[name] === value) return true;
  } catch {
    // read-only getter — নিচে defineProperty চেষ্টা
  }
  try {
    Object.defineProperty(g, name, { value, configurable: true, writable: true });
    return true;
  } catch {
    return false;
  }
}

function install() {
  if (typeof g.Buffer === 'undefined') define('Buffer', Buffer);
  // GramJS-এর crypto কোড `self.crypto.subtle` পড়ে
  if (typeof g.self === 'undefined') define('self', g);
  // GramJS `typeof window !== 'undefined'` দেখে ব্রাউজার মোড (Telegram-এর web DC) বেছে নেয়
  if (typeof g.window === 'undefined') define('window', g);
  // GramJS মডিউল লোডের সময়ই window.location.protocol পড়ে — RN-এ location থাকে না
  if (g.window && !g.window.location) {
    try {
      g.window.location = { protocol: 'https:', hostname: 'localhost', href: 'https://localhost/' };
    } catch {
      // web-এ আসল location থাকে; কিছু যায় আসে না
    }
  }

  // crypto.getRandomValues + crypto.subtle — যেটা নেই সেটাই বসাই, বিদ্যমান থাকলে ছুঁই না
  const current = g.crypto;
  const hasRandom = typeof current?.getRandomValues === 'function';
  const hasSubtle = !!current?.subtle;
  if (!hasRandom || !hasSubtle) {
    const patched: any = current || {};
    if (!hasRandom) {
      patched.getRandomValues = makeGetRandomValues((n: number) => Crypto.getRandomBytes(n));
    }
    if (!hasSubtle) {
      patched.subtle = createSubtle();
    }
    if (!define('crypto', patched)) {
      try {
        if (!hasRandom) current.getRandomValues = patched.getRandomValues;
        if (!hasSubtle) current.subtle = patched.subtle;
      } catch {
        // কোনো উপায় না থাকলে GramJS নিজেই ব্যর্থ হবে — সেটা UI-তে এরর হিসেবে দেখা যাবে
      }
    }
  }
}

install();

// সব প্ল্যাটফর্মে একই ক্লায়েন্ট প্যারাম — Telegram-এর web DC (wss://vesta.web.telegram.org:443/apiws)
export const mtprotoClientParams: Record<string, any> = {
  useWSS: true,
  networkSocket: MtWebSocket,
  deviceModel: 'TeleCove Android',
  systemVersion: 'Android',
  appVersion: '1.0.0',
  langCode: 'en',
};
