import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

// ─── গোপনীয়তা (টোকেন, api_hash, MTProto session) ───
// নেটিভে OS-level encrypted storage (expo-secure-store); ওয়েবে ব্রাউজারের
// localStorage-এ ফলব্যাক (ব্রাউজার স্যান্ডবক্সের বাইরে সুরক্ষা নেই)।
//
// ⚠️ SecureStore-এর key-তে শুধু A-Z a-z 0-9 . - _ চলতে পারে (কোলন চলবে না)।
// আগের সংস্করণে key-তে ':' ছিল, তাই Android-এ সেভ কখনোই হতো না — এখানে
// key-গুলো sanitize করা হয়, আর পুরনো key-তে কিছু থাকলে একবার মাইগ্রেট করা হয়।
const PREFIX = 'telecove_secret_';
const LEGACY_PREFIX = 'telecove:secret:';

/** SecureStore-অনুমোদিত অক্ষরে নামিয়ে আনে (খালি হলে 'default') */
const sanitizeKey = (key: string): string => {
  const safe = String(key || '').replace(/[^A-Za-z0-9._-]/g, '_');
  return safe || 'default';
};

const storageKey = (key: string): string => PREFIX + sanitizeKey(key);

/** পুরনো (কোলন-যুক্ত) key — শুধু মাইগ্রেশনের জন্য, ব্যর্থ হলে উপেক্ষা */
const legacyKeys = (key: string, sanitized: string): string[] => {
  const raw = LEGACY_PREFIX + key;
  const sorted = LEGACY_PREFIX + sanitized;
  return raw === sorted ? [raw] : [raw, sorted];
};

async function readLegacy(key: string, sanitized: string): Promise<string | null> {
  for (const legacy of legacyKeys(key, sanitized)) {
    try {
      const v = await SecureStore.getItemAsync(legacy);
      if (v !== null) return v;
    } catch {
      // এই key SecureStore গ্রহণ করে না — পরেরটা
    }
  }
  return null;
}

async function dropLegacy(key: string, sanitized: string): Promise<void> {
  for (const legacy of legacyKeys(key, sanitized)) {
    try {
      await SecureStore.deleteItemAsync(legacy);
    } catch {
      // কিছুই করার নেই — নতুন key-তে মান ঠিকই আছে
    }
  }
}

export async function getSecret(key: string): Promise<string | null> {
  if (Platform.OS === 'web') return AsyncStorage.getItem(key);
  const sanitized = sanitizeKey(key);
  try {
    const v = await SecureStore.getItemAsync(storageKey(key));
    if (v !== null) return v;
  } catch {
    // SecureStore unavailable — নিচে AsyncStorage ফলব্যাক
  }
  // আগের সংস্করণের (কোলন-যুক্ত key) মান থাকলে নতুন key-তে সরিয়ে নিই
  const legacy = await readLegacy(key, sanitized);
  if (legacy !== null) {
    try {
      await SecureStore.setItemAsync(storageKey(key), legacy, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
      await dropLegacy(key, sanitized);
    } catch {
      // মাইগ্রেশন ব্যর্থ হলেও পুরনো মান ফেরত দিই
    }
    return legacy;
  }
  // পুরনো প্লেইন-টেক্সট কপি → একবার পড়ে এনক্রিপ্টেড স্টোরে সরিয়ে দিই
  const plain = await AsyncStorage.getItem(key);
  if (plain !== null) {
    try {
      await SecureStore.setItemAsync(storageKey(key), plain, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
      await AsyncStorage.removeItem(key);
    } catch {
      // মাইগ্রেশন ব্যর্থ হলেও পুরনো মান ফেরত দিই
    }
  }
  return plain;
}

export async function setSecret(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    await AsyncStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(storageKey(key), value, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  await dropLegacy(key, sanitizeKey(key));
  await AsyncStorage.removeItem(key);
}

export async function deleteSecret(key: string): Promise<void> {
  if (Platform.OS !== 'web') {
    try {
      await SecureStore.deleteItemAsync(storageKey(key));
    } catch {
      // ignore
    }
    await dropLegacy(key, sanitizeKey(key));
  }
  await AsyncStorage.removeItem(key);
}
