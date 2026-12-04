import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { pbkdf2Sha256Hex, randomHex, sha256Hex as sha256HexSync } from './sha256';

// ─── আসল অ্যাপ লক: PIN লোকাল হ্যাশে সংরক্ষিত ───
// v2: PBKDF2-HMAC-SHA256. ওয়েবে WebCrypto, নেটিভে লোকাল pure-JS (bridge ছাড়া)।
// পুরনো v1 salt+SHA-256 verify-এ সফল হলে স্বয়ংক্রিয়ভাবে v2-তে migrate হয়।
const KEY = 'telecove:pin';
// নেটিভ Hermes-এ pure-JS KDF ধীর — ২৫k রাউন্ড যথেষ্ট ভারী, UX ঠিক রাখে।
const PBKDF2_ITERS = Platform.OS === 'web' ? 120_000 : 25_000;

const bytesToHex = (bytes: Uint8Array): string =>
  Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');

async function sha256Hex(text: string): Promise<string> {
  return sha256HexSync(text);
}

async function pbkdf2Hex(pin: string, saltHex: string, iterations = PBKDF2_ITERS): Promise<string> {
  if (Platform.OS === 'web' && crypto?.subtle) {
    const salt = new Uint8Array(saltHex.match(/.{2}/g)!.map((h) => parseInt(h, 16)));
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, key, 256);
    return bytesToHex(new Uint8Array(bits));
  }
  return pbkdf2Sha256Hex(pin, saltHex, iterations);
}

export async function hasPin(): Promise<boolean> {
  try {
    return !!(await AsyncStorage.getItem(KEY));
  } catch {
    return false;
  }
}

export async function setPin(pin: string): Promise<void> {
  const salt = randomHex(16, Crypto.getRandomValues);
  const hash = await pbkdf2Hex(pin, salt);
  await AsyncStorage.setItem(KEY, JSON.stringify({ v: 2, salt, hash, iters: PBKDF2_ITERS }));
}

export async function verifyPin(pin: string): Promise<boolean> {
  try {
    if ((await pinCooldown()) > 0) return false;
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    const { salt, hash } = data;
    if (data.v === 2) {
      const ok = (await pbkdf2Hex(pin, salt, data.iters || PBKDF2_ITERS)) === hash;
      return ok;
    }
    // v1 migration: old salt+SHA-256
    const ok = (await sha256Hex(salt + ':' + pin)) === hash;
    if (ok) await setPin(pin); // auto-migrate to v2
    return ok;
  } catch {
    return false;
  }
}

export async function clearPin(): Promise<void> {
  await AsyncStorage.removeItem(KEY);
  await AsyncStorage.removeItem(FAIL_KEY);
}

// ─── ব্রুট-ফোর্স কুলডাউন ───
const FAIL_KEY = 'telecove:pinfail';

export async function pinCooldown(): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(FAIL_KEY);
    if (!raw) return 0;
    const { until } = JSON.parse(raw);
    return Math.max(0, Math.ceil((until - Date.now()) / 1000));
  } catch {
    return 0;
  }
}

export async function recordPinFail(): Promise<number> {
  let count = 0;
  try {
    const raw = await AsyncStorage.getItem(FAIL_KEY);
    if (raw) count = JSON.parse(raw).count || 0;
  } catch {
    count = 0;
  }
  count += 1;
  const secs = count >= 8 ? 120 : count >= 5 ? 30 : 0;
  await AsyncStorage.setItem(FAIL_KEY, JSON.stringify({ count, until: Date.now() + secs * 1000 }));
  return secs;
}

export async function resetPinFail(): Promise<void> {
  await AsyncStorage.removeItem(FAIL_KEY);
}

// ─── রিকভারি কোড: একবার-দেখানো, হ্যাশে সংরক্ষিত ───
const REC_KEY = 'telecove:pinrec';

export function generateRecoveryCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = Crypto.getRandomValues(new Uint8Array(12));
  const chars = Array.from(bytes).map((b) => alphabet[b % alphabet.length]);
  return [chars.slice(0, 4).join(''), chars.slice(4, 8).join(''), chars.slice(8, 12).join('')].join('-');
}

const normRec = (code: string) => code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();

export async function setRecoveryCode(code: string): Promise<void> {
  const salt = randomHex(16, Crypto.getRandomValues);
  const hash = await pbkdf2Hex(normRec(code), salt);
  await AsyncStorage.setItem(REC_KEY, JSON.stringify({ v: 2, salt, hash, iters: PBKDF2_ITERS }));
}

export async function verifyRecoveryCode(code: string): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(REC_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    const { salt, hash } = data;
    if (data.v === 2) return (await pbkdf2Hex(normRec(code), salt, data.iters || PBKDF2_ITERS)) === hash;
    const ok = (await sha256Hex(salt + ':' + normRec(code))) === hash;
    if (ok) await setRecoveryCode(code);
    return ok;
  } catch {
    return false;
  }
}

export async function hasRecoveryCode(): Promise<boolean> {
  try {
    return !!(await AsyncStorage.getItem(REC_KEY));
  } catch {
    return false;
  }
}