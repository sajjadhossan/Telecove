import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

// ─── গোপনীয়তা (টোকেন, api_hash, MTProto session) ───
// নেটিভে OS-level encrypted storage (expo-secure-store); ওয়েবে ব্রাউজারের
// localStorage-এ ফলব্যাক (ব্রাউজার স্যান্ডবক্সের বাইরে সুরক্ষা নেই)।
const PREFIX = 'telecove:secret:';

export async function getSecret(key: string): Promise<string | null> {
  if (Platform.OS === 'web') return AsyncStorage.getItem(key);
  try {
    const v = await SecureStore.getItemAsync(PREFIX + key);
    if (v !== null) return v;
  } catch {
    // SecureStore unavailable — নিচে AsyncStorage ফলব্যাক
  }
  // পুরনো প্লেইন-টেক্সট কপি → একবার পড়ে এনক্রিপ্টেড স্টোরে সরিয়ে দিই
  const legacy = await AsyncStorage.getItem(key);
  if (legacy !== null) {
    try {
      await SecureStore.setItemAsync(PREFIX + key, legacy, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
      await AsyncStorage.removeItem(key);
    } catch {
      // মাইগ্রেশন ব্যর্থ হলেও পুরনো মান ফেরত দিই
    }
  }
  return legacy;
}

export async function setSecret(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    await AsyncStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(PREFIX + key, value, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  await AsyncStorage.removeItem(key);
}

export async function deleteSecret(key: string): Promise<void> {
  if (Platform.OS !== 'web') {
    try {
      await SecureStore.deleteItemAsync(PREFIX + key);
    } catch {
      // ignore
    }
  }
  await AsyncStorage.removeItem(key);
}
