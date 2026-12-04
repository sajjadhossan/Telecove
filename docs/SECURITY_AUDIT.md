# নিরাপত্তা অডিট — TeleCove (৪ ডিসেম্বর ২০২৬)

এই অডিটে শুধু `Telecove.zip`-এর কোড যাচাই করা হয়েছে; কোনো UI/ডিজাইন বদলানো হয়নি। রেপোতে কোনো আসল টোকেন, `api_hash`, প্রাইভেট কী বা সেশন ফাইল কমিট করা নেই।

## ১. টেলিগ্রামের তিনটি API পথ — যাচাই

| পথ | কোড | অবস্থা |
|---|---|---|
| Bot API | `lib/telegram.ts` (`getMe`, `sendDocument`, `getFile`, `deleteMessage`) | ✅ কাজ করে |
| Local Bot API Server | `ConnectScreen`/`SettingsScreen`-এর `apiBase` | ✅ একই Bot API কোড, নিজের সার্ভার |
| MTProto (api_id/api_hash) | `lib/mtprotoDirect.web.ts` (ব্রাউজারে GramJS), `server/proxy.mjs` + `lib/mtproto.ts` (Node প্রক্সি) | ✅ Hash-ভিত্তিক লগইন; নেটিভ বিল্ডে শুধু বট/প্রক্সি পথ |

### যে বাগটি ঠিক করা হয়েছে
`SyncingScreen` লগইনের payload থেকে `mode: 'direct'`, `apiId`, `apiHash`, `sessionString` ফেলে দিচ্ছিল। ফলে ফোন-লগইন সফল হলেও সেশন `bot` মোডে সেভ হতো এবং পরের আপলোড খালি বট টোকেনে ব্যর্থ হতো। এখন ওই চারটি মান সংরক্ষিত হয় (`screens/SyncingScreen.tsx`)। Direct মোডে ইনডেক্স রিফ্রেশ/ড্রাইভ সিঙ্কও চালু করা হয়েছে।

## ২. যে নিরাপত্তা ঝুঁকিগুলো ঠিক করা হয়েছে

| ঝুঁকি | আগে | এখন |
|---|---|---|
| বট টোকেন, `api_hash`, MTProto session প্লেইনটেক্সটে | `AsyncStorage`/`localStorage` | নেটিভে `expo-secure-store` (OS encrypted); পুরনো ডেটা অটো-মাইগ্রেট। ওয়েবে ব্রাউজার স্টোরেজই থাকে |
| MTProto প্রক্সি LAN/সবার জন্য খোলা | `server.listen(PORT)` → `0.0.0.0` | ডিফল্ট `127.0.0.1`; দরকার হলে `HOST=0.0.0.0` |
| যেকোনো ওয়েবসাইট থেকে প্রক্সি কল (CORS `*`) | সব origin | শুধু localhost + `ALLOWED_ORIGINS`-এর তালিকা |
| `/auth/sendCode` দিয়ে কোড/SMS স্প্যাম | কোনো সীমা নেই | IP-ভিত্তিক রেট-লিমিট (sendCode/signIn/password) |
| বিশাল JSON/body দিয়ে মেমরি ডস | কোনো সীমা নেই | JSON ১ MB, আপলোড `MAX_UPLOAD_MB` (ডিফল্ট ২১০০ MB) |
| `sessions.json` সবার পড়ার যোগ্য | ডিফল্ট permission | `0600` (owner-only) |

## ৩. বাকি ঝুঁকি (ব্যবহারের সময় খেয়াল রাখুন)

1. **বট টোকেন = বটের সম্পূর্ণ নিয়ন্ত্রণ।** ফোন শেয়ার/রুট/ব্যাকআপ করলে টোকেন বেরোতে পারে। সন্দেহ হলে BotFather-এ `/revoke` দিয়ে নতুন টোকেন নিন।
2. **MTProto session string = অ্যাকাউন্টে পূর্ণ প্রবেশাধিকার।** টেলিগ্রাম সেটিংস → Devices থেকে অপরিচিত সেশন বাদ দিন; 2FA অবশ্যই চালু রাখুন।
3. **ওয়েব বিল্ডে ব্রাউজার স্টোরেজ এনক্রিপ্টেড নয়।** পাবলিক কম্পিউটারে লগইন করবেন না; XSS হলে টোকেন চুরি হতে পারে।
4. **প্রক্সি পাবলিক করলে TLS/auth যোগ করুন।** `HOST=0.0.0.0` শুধু বিশ্বস্ত LAN-এ; ইন্টারনেটে খুললে SSH tunnel বা রিভার্স প্রক্সি + `PROXY_TOKEN`-জাতীয় auth ব্যবহার করুন। এখন auth এন্ডপয়েন্টে শুধু রেট-লিমিট আছে।
5. **PIN হ্যাশ একটি SHA-256 (salt সহ), KDF নয়।** ডিভাইস দখলে ৪–৬ সংখ্যার PIN অফলাইনে brute-force করা সম্ভব। গুরুত্বপূর্ণ ডেটার জন্য ডিভাইসের biometric/OS encryption-এর উপর নির্ভর করুন।
6. **`app.json`-এ পুরনো EAS `projectId`/`owner: arcadalabs` আছে।** গোপন কিছু নয়, কিন্তু `eas update` চালালে ভুল অ্যাকাউন্টে যেতে পারে — নিজের Expo অ্যাকাউন্টে `eas init` দিয়ে বদলে নিন।
7. **`telegram` প্যাকেজ (GramJS) archived।** ভবিষ্যতে `teleproto`-তে migrate করা ভালো; এখন API সামঞ্জস্যপূর্ণ।

## ৪. যাচাই কমান্ড

```bash
npm ci
node node_modules/typescript/lib/tsc.js --noEmit   # ০ error
node --check server/proxy.mjs
```

প্রক্সি স্মোক টেস্ট: `/health` → 200, `Origin: https://evil.example` → 403, localhost origin → 200।
