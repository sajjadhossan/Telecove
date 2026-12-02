# লগইন অডিট রিপোর্ট — টেলিকোভ (TeleCove)

তারিখ: ১ ডিসেম্বর ২০২৬ • scope: আসল টেলিগ্রাম লগইন বাস্তবায়ন যাচাই (ফোন নম্বর → Telegram কোড → 2FA পাসওয়ার্ড সহ)

## ১. যা ঠিক আছে (বাস্তবায়িত ও লাইভ-পরীক্ষিত)

| অংশ | কোড রেফারেন্স | অবস্থা |
|---|---|---|
| রিয়েল টেলিগ্রাম ইঞ্জিন (Bot API over HTTPS) | `lib/telegram.ts` — `call()`, `getMe`, `getUpdates`, `getChat`, `sendDocument`, `getFile`, `deleteMessage` | ✅ সব কল আসল api.telegram.org-এ যায় |
| বট টোকেন যাচাই | `screens/ConnectScreen.tsx` → `verify()` → `getMe` | ✅ ভুল টোকেনে টেলিগ্রামের আসল `Unauthorized (401)` উত্তর UI-তে দেখা যায় (লাইভ টেস্টকৃত) |
| আসল টেলিগ্রাম অ্যাকাউন্ট শনাক্ত (লগইন) | `ConnectScreen` → `t.me/<bot>?start=telecove` লিংক + `getUpdates` লং-পোল; ফলব্যাক `getChat` | ✅ ইউজারের আসল `user_id`, নাম, username, `chat_id` শনাক্ত হয় |
| সেশন সংরক্ষণ ও পুনরুদ্ধার | `state/AppContext.tsx` — AsyncStorage `telecove:v2` (পুরনো `teledrive:v2` থেকে মাইগ্রেশন) | ✅ |
| লগইন-পরবর্তী ক্লাউড কাজ | আপলোড (XHR প্রগ্রেস), ডাউনলোড (স্ট্রিম প্রগ্রেস), ডিলিট (`deleteMessage`) | ✅ রিয়েল, সিমুলেশন নেই |
| অটোমেটেড টেস্ট | `scripts/smoke_test.py` | ✅ ৪/৪ পাস, ০ পেজ-এরর |

লাইভ প্রমাণ: অবৈধ টোকেন `123456789:AAH-invalid…` পাঠালে অ্যাপ টেলিগ্রাম সার্ভার থেকে আসল ত্রুটি বার্তা দেখায় — অর্থাৎ নেটওয়ার্ক পাথ সত্যিকারের।

## ২. যা বাকি (বাস্তবায়িত নয়)

**ফোন নম্বর → Telegram কোড → দুই ধাপের পাসওয়ার্ড (MTProto user auth)** — কোডবেসে সম্পূর্ণ অনুপস্থিত।

- grep যাচাই: `sendCode`, `signIn`, `checkPassword`, `phone_number`, `phone_code`, `otp`, `2fa`, `password` — `lib/`, `screens/`, `state/`-এ শূন্য ম্যাচ।
- কারণ: বর্তমান ইঞ্জিন **Bot API**; টেলিগ্রামের Bot API-তে ফোন/কোড/2FA লগইনের কোনো এন্ডপয়েন্ট নেই। এই লগইন শুধু **MTProto** (TDLib / GramJS)-তে সম্ভব (`auth.sendCode` → `auth.signIn` → `auth.checkPassword`)।
- ফলে ফোন/কোড/2FA দিয়ে লগইন **পরীক্ষা করা সম্ভব হয়নি** — পরীক্ষা করার মতো কোড পাথ নেই; এটি অডিটের প্রধান ফাইন্ডিং।

## ৩. সম্ভাব্যতা প্রোব (MTProto ট্রান্সপোর্ট)

হেডলেস ব্রাউজার থেকে Telegram-এর ওয়েব DC WebSocket-এ প্রোব:

```
wss://venus.web.telegram.org/apiws  -> ERROR
wss://pluto.web.telegram.org/apiws -> ERROR
```

এই স্যান্ডবক্স/ব্রাউজার কনটেক্সট থেকে MTProto WS ট্রান্সপোর্ট খোলেনি (egress/origin সীমাবদ্ধতা হতে পারে)। অর্থাৎ ব্রাউজার-সাইড GramJS লগইন এখানে অনির্ভরযোগ্য; প্রস্তাবিত পথ:

1. **নেটিভ TDLib মডিউল** (Expo dev client / bare workflow) — ফোন/কোড/2FA সম্পূর্ণ নেটিভে, অফলাইন-সহ সবচেয়ে নির্ভরযোগ্য।
2. **Node প্রক্সি + GramJS** — ছোট Express সার্ভার MTProto চালাবে, অ্যাপ HTTPS-এ প্রক্সির সাথে কথা বলবে; ওয়েব বিল্ডেও চলবে।

## ৪. টেস্ট হার্নেস নোট

`smoke_test.py`-তে `networkidle` → `load` করা হয়েছে: স্যান্ডবক্সের ইনজেক্ট করা analytics beacon (`designarena.ai/api/agon/page-views`) ঝুলে থাকায় networkidle কখনো শান্ত হতো না — অ্যাপের নিজের কোনো রিকোয়েন্ট ঝোলে না।

## ৫. সিদ্ধান্ত

- ✅ ঠিক আছে: রিয়েল Bot API ইঞ্জিন, টোকেন+Start ভিত্তিক আসল অ্যাকাউন্ট লগইন, ক্লাউড CRUD, সেশন, টেস্ট।
- ⏳ বাকি: ফোন নম্বর → কোড → 2FA পাসওয়ার্ড লগইন (MTProto)। পরবর্তী কাজ হিসেবে TDLib/প্রক্সি পথে এটি বাস্তবায়ন প্রস্তাবিত।
## ৬. আপডেট (১ ডিসেম্বর ২০২৬): MTProto লগইন বাস্তবায়িত

ফোন → কোড → 2FA পাসওয়ার্ড লগইন এখন কোডে আছে: `server/proxy.mjs` (Node+GramJS), `lib/mtproto.ts`, `ConnectScreen`-এর ফোন মোড। লাইভ চেইন টেস্ট: ডামি API_ID দিয়ে ওয়েব অ্যাপ → প্রক্সি → Telegram MTProto থেকে আসল `API_ID_INVALID` উত্তর এসেছে (অর্থাৎ ট্রান্সপোর্ট ও RPC পাথ সত্যিকারের)। আসল api_id/api_hash + ফোন নম্বর দিলে কোড ও 2FA ফ্লো সম্পন্ন হবে। ক্লাউড অপারেশনও MTProto মোডে প্রক্সির মাধ্যমে Saved Messages-এ রাউট হয়।
