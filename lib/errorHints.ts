// ─── ব্যর্থতার কারণ-ভিত্তিক সমাধান হিন্ট ───
// প্রতিটি হিন্টের সাথে এক-ক্লিক অ্যাকশন: গাইড/সেটিংস নেভিগেশন বা সরাসরি ফিক্স

export type HintAction = 'devguide' | 'settings' | 'renew' | 'pick' | 'retry';

export interface ErrorHint {
  text: string;
  button: string;
  icon: string;
  action: HintAction;
}

export function errorHint(error: string | undefined, mode?: 'bot' | 'mtproto' | 'direct'): ErrorHint | null {
  const e = error || '';
  if (/সীমা|413|৫০ MB|50 MB|২০ MB|20 MB/.test(e)) {
    return mode === 'mtproto'
      ? { text: 'MTProto সীমা ২ GB/ফাইল — ফাইল ছোট করুন বা ভাগ করে পাঠান', button: 'গাইড', icon: 'resize', action: 'devguide' }
      : { text: 'Bot API সীমা (৫০/২০ MB) — Local Bot API Server যুক্ত করলে ২০০০ MB চলবে', button: 'সেটিংস', icon: 'server', action: 'settings' };
  }
  if (/প্রক্সি|proxy/i.test(e)) {
    return { text: 'পুরোনো প্রক্সি-সেশন আর কাজ করছে না — ফোন নম্বর দিয়ে সরাসরি আবার লগইন করুন (কোনো সার্ভার লাগে না)', button: 'সেটিংস', icon: 'phone-portrait', action: 'settings' };
  }
  if (/Unauthorized|401|টোকেন|token/i.test(e)) {
    return { text: 'বট টোকেন অবৈধ/মেয়াদোত্তীর্ণ — নতুন টোকেন দিয়ে সংযুক্ত করুন', button: 'সেটিংস', icon: 'key', action: 'settings' };
  }
  if (/অনুমতি|permission|403/i.test(e)) {
    return { text: 'অনুমতি নেই/হারিয়ে গেছে — এক ক্লিকে নবায়ন করুন', button: 'নবায়ন', icon: 'shield-checkmark', action: 'renew' };
  }
  if (/অ্যাক্সেসযোগ্য নেই|হ্যান্ডেল|410/.test(e)) {
    return { text: 'সোর্স ফাইল আর অ্যাক্সেসযোগ্য নেই — ফাইলটি আবার বাছাই করুন', button: 'আবার বাছাই', icon: 'add-circle', action: 'pick' };
  }
  if (/ইন্টিগ্রিটি|verification|409/.test(e)) {
    return { text: 'আপলোডের সাইজ মিলছে না — অটো-রিট্রই চলবে; চাইলে এখনই আবার চেষ্টা করুন', button: 'রিট্রই', icon: 'shield-checkmark', action: 'retry' };
  }
  if (/নেটওয়ার্ক|network|পৌঁছানো যায়নি|timeout|ECONN|fetch/i.test(e)) {
    return { text: 'নেটওয়ার্ক সমস্যা — অটো-রিট্রই চলবে; চাইলে এখনই আবার চেষ্টা করুন', button: 'রিট্রই', icon: 'wifi', action: 'retry' };
  }
  return null;
}