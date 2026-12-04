# নিরাপত্তা অডিট — TeleCove (৪ ডিসেম্বর ২০২৬)

এই অডিটে শুধু `Telecove.zip`-এর কোড যাচাই করা হয়েছে; কোনো UI/ডিজাইন বদলানো হয়নি। রেপোতে কোনো আসল টোকেন, `api_hash`, প্রাইভেট কী বা সেশন ফাইল কমিট করা নেই।

## ১. টেলিগ্রামের তিনটি API পথ — যাচাই

| পথ | কোড | অবস্থা |
|---|---|---|
| Bot API | `lib/telegram.ts` (`getMe`, `sendDocument`, `getFile`, `deleteMessage`) | ✅ কাজ করে |
| Local Bot API Server | `ConnectScreen`/`SettingsScreen`-এর `apiBase` | ✅ একই Bot API কোড, নিজের সার্ভার |
| MTProto (API ID/hash) | `lib/mtprotoDirect.web.ts` (ব্রাউজারে GramJS), `server/proxy.mjs` + `lib/mtproto.ts` (Node প্রক্সি) | ✅ Hash-ভিত্তিক লগইন; নেটিভ বিল্ডে `EXPO_PUBLIC_MT_PROXY_URL` দিলে প্রক্সি |

### যে বাগটি ঠিক করা হয়েছে
`SyncingScreen` লগইনের payload থেকে `mode: 'direct'`, `apiId`, `apiHash`, `sessionString` ফেলে দিচ্ছিল। ফলে ফোন-লগইন সফল হলেও সেশন `bot` মোডে সেভ হতো এবং পরের আপলোড খালি বট টোকেনে ব্যর্থ হতো। এখন ওই চারটি মান সংরক্ষিত হয় (`screens/SyncingScreen.tsx`)। Direct মোডে ইনডেক্স রিফ্রেশ/ড্রাইভ সিঙ্কও চালু করা হয়েছে।

## ২. যে নিরাপত্তা ঝুঁকিগুলো ঠিক করা হয়েছে

| ঝুঁকি | আগে | এখন |
|---|---|---|
| বট টোকেন, `api_hash`, MTProto session string ও proxy `sessionId` প্লেইনটেক্সটে | `AsyncStorage`/`localStorage` | নেটিভে `expo-secure-store` (OS encrypted); পুরনো ডেটা অটো-মাইগ্রেট। ওয়েবে ব্রাউজার স্টোরেজই থাকে |
| লগআউট/অ্যাকাউন্ট বদলার পর পুরনো সিক্রেট থেকে যাওয়া | SecureStore key মুছত না | session বদলালে/লগআউটে আগের key মুছে যায় (`clearSessionSecrets`) |
| MTProto সেশনে botConfig প্রাধান্য পেয়ে Bot API-তে যাওয়া | স্টোরেজ বট থাকলে MTProto proxy বাদ পড়ত | `botConfig` শুধু bot মোডে; mtproto/direct-এ proxy/অ্যাকাউন্ট |
| MTProto প্রক্সি LAN/সবার জন্য খোলা | `server.listen(PORT)` → `0.0.0.0` | ডিফল্ট `127.0.0.1`; দরকার হলে `HOST=0.0.0.0` |
| যেকোনো ওয়েবসাইট থেকে প্রক্সি কল (CORS `*`) | সব origin | শুধু localhost + `ALLOWED_ORIGINS`-এর তালিকা |
| `/auth/sendCode` দিয়ে কোড/SMS স্প্যাম | কোনো সীমা নেই | IP-ভিত্তিক রেট-লিমিট (sendCode/signIn/password) |
| বিশাল JSON/body দিয়ে মেমরি ডস | কোনো সীমা নেই | JSON ১ MB, আপলোড `MAX_UPLOAD_MB` (ডিফল্ট ২১০০ MB) |
| `sessions.json` সবার পড়ার যোগ্য | ডিফল্ট permission | `0600` (owner-only) |

## ৩. বাকি ঝুঁকি (ব্যবহারের সময় খেয়াল রাখুন)

1. **বট টোকেন = বটের সম্পূর্ণ নিয়ন্ত্রণ।** ফোন শেয়ার/রুট/ব্যাকআপ করলে টোকেন বেরোতে পারে। সন্দেহ হলে BotFather-এ `/revoke` দিয়ে নতুন টোকেন নিন।
2. **MTProto session string = অ্যাকাউন্টে পূর্ণ প্রবেশাধিকার।** টেলিগ্রাম সেটিংস → Devices থেকে অপরিচিত সেশন বাদ দিন; 2FA অবশ্যই চালু রাখুন।
3. **ওয়েব বিল্ডে ব্রাউজার স্টোরেজ এনক্রিপ্টেড নয়।** পাবলিক কম্পিউটারে লগইন করবেন না; XSS হলে টোকেন চুরি হতে পারে।
4. **প্রক্সি পাবলিক/LAN-এ হলে `PROXY_TOKEN` অবশ্যই দিন।** `HOST=0.0.0.0` শুধু বিশ্বস্ত নেটওয়ার্কে ব্যবহার করুন; প্রক্সিতে `PROXY_TOKEN` সেট করলে `/health` ছাড়া সব route-এ bearer token লাগবে। ইন্টারনেটে খুললে SSH tunnel বা TLS রিভার্স প্রক্সির পেছনে রাখুন।
5. **PIN/রিকভারি কোড এখন PBKDF2-HMAC-SHA256 (web-এ native subtle; native-এ hardened iterated fallback)।** পুরনো v1 SHA-256 হ্যাশ verify-এ সফল হলে স্বয়ংক্রিয়ভাবে v2-তে migrate হয়। তবু ছোট PIN-এর চেয়ে ডিভাইস biometric/OS encryption বেশি নিরাপদ।
6. **প্রক্সি সেশন ফাইল optional এনক্রিপশন।** `SESSIONS_ENCRYPTION_KEY` দিলে `server/sessions.json` AES-256-GCM এনক্রিপ্টেড; না দিলে `0600` ফাইল। প্রোডাকশনে কী দেওয়া ভালো।
7. **`telegram` প্যাকেজ (GramJS) archived।** ভবিষ্যতে `teleproto`-তে migrate করা ভালো; এখন API সামঞ্জস্যপূর্ণ।
8. **`app.json`-এর `name`/`slug` এখনো `Agon Preview`/`agon-preview`।** এটি UI নয়, app identity — TeleCove ব্র্যান্ডিং চাইলে বদলাতে হবে।

## ৪. যাচাই কমান্ড

```bash
npm ci
node node_modules/typescript/lib/tsc.js --noEmit   # ০ error
node --check server/proxy.mjs
node scripts/live_check.mjs                        # env না থাকলে skip

# আসল ক্রেডেনশিয়াল থাকলে (SMS পাঠায় না):
TELEGRAM_BOT_TOKEN=... TELEGRAM_API_ID=... TELEGRAM_API_HASH=... \
MT_PROXY_URL=http://127.0.0.1:8082 npm run check:live
```

প্রক্সি স্মোক টেস্ট: `/health` → 200, `Origin: https://evil.example` → 403, localhost origin → 200।
