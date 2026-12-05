// ─── MTProto রানটাইম: RN/Hermes-এ GramJS চালানোর প্রয়োজনীয় global সেটআপ ───
// ক্রম গুরুত্বপূর্ণ: `./mtprotoGlobals` আগে (Buffer/self/window/RNG), তারপর noble-নির্ভর subtle।
// `telegram` ইমপোর্টের আগে এই মডিউলটি লোড হতে হবে (lib/mtprotoDirect.ts-এর প্রথম import)।
import './mtprotoGlobals';
import { createSubtle } from './mtprotoWebcrypto';
import { MtWebSocket } from './mtprotoSocket';

const g = globalThis as any;

if (!g.crypto) {
  Object.defineProperty(g, 'crypto', { value: {}, configurable: true, writable: true });
}
if (!g.crypto.subtle) {
  try {
    g.crypto.subtle = createSubtle();
  } catch {
    // read-only — defineProperty চেষ্টা
    Object.defineProperty(g.crypto, 'subtle', { value: createSubtle(), configurable: true });
  }
}

// সব প্ল্যাটফর্মে একই ক্লায়েন্ট প্যারাম — Telegram-এর web DC (wss://vesta.web.telegram.org:443/apiws)
export const mtprotoClientParams: Record<string, any> = {
  useWSS: true,
  networkSocket: MtWebSocket,
  deviceModel: 'TeleCove Android',
  systemVersion: 'Android',
  appVersion: '1.0.0',
  langCode: 'en',
};
