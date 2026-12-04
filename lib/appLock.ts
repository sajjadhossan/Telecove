import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';

// ─── আসল অ্যাপ লক: PIN লোকাল হ্যাশে (salt + SHA-256) সংরক্ষিত ───
const KEY = 'telecove:pin';

async function sha256(text: string): Promise<string> {
  if (Platform.OS === 'web' && crypto?.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text);
}

export async function hasPin(): Promise<boolean> {
  try {
    return !!(await AsyncStorage.getItem(KEY));
  } catch {
    return false;
  }
}

export async function setPin(pin: string): Promise<void> {
  const salt = Array.from(Crypto.getRandomValues(new Uint8Array(8)))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const hash = await sha256(salt + ':' + pin);
  await AsyncStorage.setItem(KEY, JSON.stringify({ salt, hash }));
}

export async function verifyPin(pin: string): Promise<boolean> {
  try {
    if ((await pinCooldown()) > 0) return false;
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return false;
    const { salt, hash } = JSON.parse(raw);
    return (await sha256(salt + ':' + pin)) === hash;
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
  const salt = Array.from(Crypto.getRandomValues(new Uint8Array(8)))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const hash = await sha256(salt + ':' + normRec(code));
  await AsyncStorage.setItem(REC_KEY, JSON.stringify({ salt, hash }));
}

export async function verifyRecoveryCode(code: string): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(REC_KEY);
    if (!raw) return false;
    const { salt, hash } = JSON.parse(raw);
    return (await sha256(salt + ':' + normRec(code))) === hash;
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