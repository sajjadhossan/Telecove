// ─── বিল্ড-টাইম কনফিগার (GitHub Actions secrets → APK-তে bake) ───
// workflow `EXPO_PUBLIC_TG_*` env দেয়; Expo bundle বানানোর সময় মানগুলো inline হয়ে যায়।
// কিছু সেট না থাকলে খালি থাকে — অ্যাপ আগের মতোই ম্যানুয়াল এন্ট্রি দেখাবে।
const str = (v: string | undefined): string => (v || '').trim();

export const BAKED_API_ID = Number(str(process.env.EXPO_PUBLIC_TG_API_ID)) || 0;
export const BAKED_API_HASH = str(process.env.EXPO_PUBLIC_TG_API_HASH);
export const BAKED_BOT_TOKEN = str(process.env.EXPO_PUBLIC_TG_BOT_TOKEN);
export const BAKED_BOT_API_BASE = str(process.env.EXPO_PUBLIC_TG_API_BASE) || 'https://api.telegram.org';

/** api_id + api_hash দুটোই বেক করা থাকলে লগইন স্ক্রিনে আর টাইপ করতে হবে না */
export const HAS_BAKED_CREDS = BAKED_API_ID > 0 && BAKED_API_HASH.length > 0;

/** buildConfig-এ সত্যিকারের কিছু বেক আছে কিনা (Settings/ডায়াগনস্টিকে দেখানোর জন্য) */
export const HAS_BAKED_ANY = HAS_BAKED_CREDS || BAKED_BOT_TOKEN.length > 0;
