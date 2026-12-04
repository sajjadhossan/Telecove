import type { BotConfig } from './types';
import { deleteSecret, getSecret, setSecret } from './secureStore';

// ─── একবারের বট সেটআপ: স্টোরেজ গন্তব্য (ফাইল এই বটের চ্যাটে যাবে) ───
// বট টোকেন = সম্পূর্ণ বট নিয়ন্ত্রণ — নেটিভে SecureStore-এ রাখা হয়।
const KEY = 'telecove:bot';

export async function getBotConfig(): Promise<BotConfig | null> {
  try {
    const raw = await getSecret(KEY);
    return raw ? (JSON.parse(raw) as BotConfig) : null;
  } catch {
    return null;
  }
}

export async function setBotConfig(cfg: BotConfig): Promise<void> {
  await setSecret(KEY, JSON.stringify(cfg));
}

export async function clearBotConfig(): Promise<void> {
  await deleteSecret(KEY);
}
