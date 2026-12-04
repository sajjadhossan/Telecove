# টেলিগ্রাম API — বাস্তবায়িত ইঞ্জিন (v2)

এই অ্যাপে তিনটি পথে আসল টেলিগ্রাম API ব্যবহার করা হয় — কোনো সিমুলেশন নেই:

| পথ | ক্লায়েন্ট | ব্যবহার |
|---|---|---|
| Bot API | `lib/telegram.ts` | বট টোকেন দিয়ে আপলোড/ডাউনলোড/ডিলিট |
| Local Bot API Server | `lib/telegram.ts` (`apiBase`) | একই কোড, নিজের সার্ভারে ২০০০ MB |
| MTProto (API ID/hash) | `lib/mtprotoDirect.web.ts`, `server/proxy.mjs` + `lib/mtproto.ts` | ফোন → কোড → 2FA; Saved Messages-এ ২ GB |

## বাস্তবায়িত এন্ডপয়েন্ট

| কাজ | এন্ডপয়েন্ট | প্রগ্রেস |
|---|---|---|
| বট যাচাই | `getMe` | — |
| আসল ইউজার/চ্যাট শনাক্ত (লগইন) | `getUpdates` (লং-পোল + offset) | — |
| আপলোড | `sendDocument` (multipart, XHR) | `upload.onprogress` আসল বাইট |
| ডাউনলোড | `getFile` → `/file/bot<token>/<path>` | fetch stream / expo-file-system |
| ডিলিট | `deleteMessage` | — |
| ম্যানুয়াল চ্যাট ফলব্যাক | `getChat` | — |

ফাইল জমা হয় ইউজারের আসল টেলিগ্রাম প্রাইভেট চ্যাটে (বটের সাথে) = আনলিমিটেড ক্লাউড স্টোরেজ। ড্রাইভ ইনডেক্স (message_id + file_id) লোকাল AsyncStorage-এ সেভ হয়, কারণ Bot API-তে চ্যাট হিস্ট্রি লিস্ট করার এন্ডপয়েন্ট নেই — এটি টেলিগ্রামের বাস্তব সীমা।

## বাস্তব সীমা

| সার্ভার | আপলোড | ডাউনলোড |
|---|---|---|
| api.telegram.org | ৫০ MB | ২০ MB |
| নিজের Local Bot API Server | ২০০০ MB | ২০০০ MB |

অ্যাপ আপলোড/ডাউনলোডের আগে সীমা চেক করে বাস্তব ত্রুটি বার্তা দেখায়। সেটিংস → API সার্ভার-এ নিজের সার্ভার বসালে সীমা স্বয়ংক্রিয়ভাবে শিথিল হয়।

## Local Bot API Server সেটআপ

1. [my.telegram.org](https://my.telegram.org) → `api_id`, `api_hash`
2. চালান:

```bash
docker run -d --name tg-bot-api \
  -p 8081:8081 \
  aiogram/telegram-bot-api:latest \
  --api-id=12345 --api-hash=your_api_hash \
  --http-port=8081 --dir=/data
```

3. অ্যাপ: সেটিংস → API সার্ভার → `http://localhost:8081`

## লগইন ফ্লো (বাস্তবায়িত)

1. ইউজার @BotFather থেকে `/newbot` টোকেন আনে
2. অ্যাপ `getMe` দিয়ে টোকেন যাচাই করে (ভুল হলে টেলিগ্রামের আসল error description দেখায়)
3. `t.me/<bot>?start=telecove` লিংক খোলে; ইউজার Start চাপলে `getUpdates`-এ আসল `message.from` (ইউজার আইডি, নাম, ইউজারনেম) ও `chat.id` পাওয়া যায়
4. আগে থেকে Start করা থাকলে `getUpdates(offset=-1)` থেকেই শনাক্ত; না মিললে ম্যানুয়াল `chat_id` + `getChat` ফলব্যাক
5. সেশন নেটিভে OS-এনক্রিপ্টেড SecureStore-এ সেভ হয়; ওয়েবে ব্রাউজার স্টোরেজে (পাবলিক কম্পিউটারে লগইন করবেন না)

## MTProto ইউজার অ্যাকাউন্ট (বাস্তবায়িত)

ইউজার-অ্যাকাউন্ট দিয়ে সরাসরি আপলোড (২ GB/ফাইল, Premium ৪ GB):

- **ওয়েব:** ব্রাউজার-সাইড GramJS — `lib/mtprotoDirect.web.ts`
- **নেটিভ/ঐচ্ছিক:** Node+GramJS প্রক্সি — `server/proxy.mjs`, `EXPO_PUBLIC_MT_PROXY_URL` দিয়ে চালু
- **লগইন স্ক্রিন:** API ID/hash একবার দিলে SecureStore-এ সেভ থাকে

### অটো Vault চ্যানেল

লগইনের পর অ্যাপ/প্রক্সি নিজে থেকেই **`TeleCove Vault`** নামে একটি private megagroup তৈরি করে (আগে থাকলে সেটাই ব্যবহার করে) এবং নতুন ফাইল সেখানে রাখে। তালিকা/ডাউনলোড/ডিলিট `v:<msgId>` রেফারেন্সে চলে, পুরনো Saved Messages ফাইল `<msgId>` দিয়ে আগের মতোই কাজ করে।

- চ্যানেল তৈরি না হলে (FloodWait/লিমিট) **Saved Messages-এ ফলব্যাক** — কাজ আটকায় না
- বন্ধ করতে: `EXPO_PUBLIC_TELECOVE_VAULT=off` (ওয়েব direct) / `TELECOVE_VAULT=off` (প্রক্সি)
- Vault মানে private, কিন্তু **secret/E2E নয়** — Telegram cloud server ডেটা পড়তে পারে

বিস্তারিত: [`MTProto_PROXY.md`](MTProto_PROXY.md)

## ক্রেডেনশিয়াল একবার সেটআপ (এনক্রিপ্টেড)

কোড বা রেপোতে কোনো `api_hash`/বট টোকেন রাখা হয় না। অ্যাপে **একবার** দিলে OS-এর এনক্রিপ্টেড স্টোরে সেভ হয় এবং পরেরবার নিজে থেকেই ব্যবহৃত/পূরণ হয়।

| মান | কোথা থেকে | কোথায় সেভ হয় | পরেরবার |
|---|---|---|---|
| `api_id` + `api_hash` | [my.telegram.org](https://my.telegram.org) → API development tools | `lib/apiCreds.ts` → SecureStore | ফোন-লগইনে অটো-ফিল |
| বট টোকেন (লগইন) | @BotFather → `/newbot` | session secret (`lib/sessionSecrets.ts`) → SecureStore | লগইন করা থাকলে অটো-ব্যবহৃত |
| স্টোরেজ বট | @BotFather → `/newbot` | `lib/botConfig.ts` → SecureStore | সেটিংসে সেভ অবস্থায় থাকে |

### ধাপ

**ফোন নম্বর (MTProto):**
1. লগইন → **📱 ফোন নম্বর**
2. `API ID` ও `API hash` দিন (একবার)
3. ফোন → কোড → 2FA → লগইন
4. পরে Settings-এ “সেভ আছে — সেটআপ লাগবে না” দেখাবে

**বট টোকেন:**
1. লগইন → **🤖 বট টোকেন** → টোকেন → Telegram-এ Start
2. চাইলে লগইনের পর **সেটিংস → স্টোরেজ বট (একবার সেটআপ)**-এ স্টোরেজ বট দিন

### এনক্রিপশন ও স্থায়িত্ব

- নেটিভে `expo-secure-store`: Android Keystore / iOS Keychain, `WHEN_UNLOCKED_THIS_DEVICE_ONLY` — অন্য ডিভাইসে backup/transfer হয় না
- Android Auto Backup থেকে SecureStore ডিফল্টেই বাদ থাকে
- অ্যাপ বন্ধ/রিস্টার্ট/আপডেটে ✅ থাকে; Android uninstall/clear-data-তে ❌ মুছে যায়
- ইচ্ছাকৃত **লগআউটে** `api_id`/`api_hash` থাকে, কিন্তু বট টোকেন ও MTProto session মুছে যায় (নিরাপত্তার জন্য)
- ভুলে যাওয়া/বদলাতে: Settings → “API আইডি/হ্যাশ” বা “স্টোরেজ বট” থেকে মুছে আবার দিন

> ওয়েবে SecureStore নেই — ব্রাউজার স্টোরেজে থাকে (OS-এনক্রিপ্টেড নয়)। পাবলিক কম্পিউটারে লগইন করবেন না। APK-তে hardcode করা টোকেন যে কেউ বের করতে পারে, তাই সেটা করা হয় না।

## নিরাপত্তা নোট

- বট টোকেন = চাবি; নেটিভে SecureStore-এ এনক্রিপ্টেড, ওয়েবে ব্রাউজার স্টোরেজে — কোনো থার্ড-পার্টিতে যায় না
- `api_hash`, MTProto session string এবং proxy `sessionId`-ও নেটিভে SecureStore-এ রাখা হয়
- সব কল HTTPS (নিজের সার্ভার হলে তার নিজের TLS দায়িত্ব ইউজারের)
- প্রোডাকশনে টোকেন সার্ভার-সাইডে রাখা ভালো; এই অ্যাপটি পিওর ক্লায়েন্ট-সাইড ড্রাইভ

## লাইভ যাচাই

আসল ক্রেডেনশিয়াল দিয়ে (শুধু env থেকে পড়ে, প্রিন্ট করে না):

```bash
TELEGRAM_BOT_TOKEN=... TELEGRAM_API_ID=... TELEGRAM_API_HASH=... \
MT_PROXY_URL=http://127.0.0.1:8082 npm run check:live
```

এই কমান্ড SMS/কোড পাঠায় না — শুধু টোকেন, API ফরম্যাট ও প্রক্সি হেলথ যাচাই করে। আসল লগইন/আপলোডের E2E টেস্ট অ্যাপে কোড ও 2FA দিয়ে করতে হবে।
