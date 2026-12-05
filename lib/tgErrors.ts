// ─── Telegram-এর কাঁচা error → বোধগম্য বাংলা বার্তা ───
// GramJS/Bot API দুটোরই উত্তর এখান দিয়ে যায়; অজানা error হলে মূল বার্তাই থাকে।

function rawMessage(e: unknown): string {
  if (!e) return '';
  if (typeof e === 'string') return e;
  const m = (e as any)?.message;
  return typeof m === 'string' ? m : String(e);
}

export function friendlyTgError(e: unknown, fallback = 'অজানা ত্রুটি'): string {
  const raw = rawMessage(e).trim();
  if (!raw) return fallback;

  const flood = raw.match(/FLOOD_WAIT_?(\d+)?/i);
  if (flood) {
    const sec = Number(flood[1] || 0);
    if (sec > 0) {
      const human = sec >= 3600 ? `${Math.ceil(sec / 3600)} ঘণ্টা` : sec >= 60 ? `${Math.ceil(sec / 60)} মিনিট` : `${sec} সেকেন্ড`;
      return `অনেকবার চেষ্টা হয়েছে — টেলিগ্রাম ${human} অপেক্ষা করতে বলছে`;
    }
    return 'অনেকবার চেষ্টা হয়েছে — কিছুক্ষণ পরে আবার চেষ্টা করুন';
  }

  if (/API_ID_INVALID|API_ID_PUBLISHED_FLOOD|API_ID_PERMISSION_DENIED/i.test(raw)) {
    return 'API আইডি/হ্যাশ ভুল বা বাতিল হয়েছে — my.telegram.org থেকে সঠিক api_id ও api_hash দিন';
  }
  if (/PHONE_NUMBER_INVALID|PHONE_NUMBER_EMPTY/i.test(raw)) {
    return 'ফোন নম্বরটি সঠিক নয় — দেশের কোডসহ দিন (যেমন +8801XXXXXXXXX)';
  }
  if (/PHONE_NUMBER_BANNED|USER_DEACTIVATED_BAN|USER_DEACTIVATED/i.test(raw)) {
    return 'এই নম্বর/অ্যাকাউন্ট টেলিগ্রামে নিষিদ্ধ বা নিষ্ক্রিয় করা হয়েছে';
  }
  if (/PHONE_CODE_INVALID|PHONE_CODE_EMPTY/i.test(raw)) {
    return 'কোডটি ভুল — টেলিগ্রামে দেখানো কোডটি আবার মিলিয়ে দিন';
  }
  if (/PHONE_CODE_EXPIRED/i.test(raw)) {
    return 'কোডের সময় শেষ হয়ে গেছে — "আবার কোড পাঠান" চাপুন';
  }
  if (/PHONE_CODE_HASH_EMPTY|PHONE_CODE_HASH_INVALID/i.test(raw)) {
    return 'কোড পাঠানোর সেশন পাওয়া যায়নি — আবার কোড পাঠান';
  }
  if (/SESSION_PASSWORD_NEEDED/i.test(raw)) {
    return 'অ্যাকাউন্টে 2FA চালু আছে — ক্লাউড পাসওয়ার্ড দিন';
  }
  if (/PASSWORD_HASH_INVALID/i.test(raw)) {
    return '2FA পাসওয়ার্ডটি ভুল — আবার চেষ্টা করুন';
  }
  if (/AUTH_KEY_UNREGISTERED|AUTH_KEY_INVALID|SESSION_REVOKED|USER_AUTHORIZATION/i.test(raw)) {
    return 'সেশন মেয়াদোত্তীর্ণ বা বাতিল হয়েছে — আবার লগইন করুন';
  }
  if (/WEBSOCKET|WebSocket|socket|ECONN|ENOTFOUND|network|Network|fetch|TIMEOUT|timeout/i.test(raw)) {
    return 'টেলিগ্রামের সাথে সংযোগ ব্যর্থ — ইন্টারনেট দেখে আবার চেষ্টা করুন (Wi-Fi/মোবাইল ডেটা বদলে দেখতে পারেন)';
  }
  if (/api_id|api_hash/i.test(raw)) {
    return 'API আইডি/হ্যাশ সমস্যা — my.telegram.org থেকে আবার যাচাই করুন';
  }
  return raw;
}
