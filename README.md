# ☁️ টেলিকোভ (TeleCove)

**আপনার পুরো ফোন — আসল টেলিগ্রাম ক্লাউডে।** টেলিগ্রামের আনলিমিটেড ক্লাউড স্টোরেজের উপর ভিত্তি করে তৈরি একটি ড্রাইভ + A to Z অটো ব্যাকআপ অ্যাপ। React Native + Expo + TypeScript দিয়ে বানানো, UI সম্পূর্ণ বাংলায়।

> ✅ **রিয়েল ইঞ্জিন (v2.0):** কোনো সিমুলেশন নেই। সব কল সরাসরি টেলিগ্রামের আসল Bot API সার্ভারে (`api.telegram.org`) যায় — আসল আপলোড (XHR প্রগ্রেস), আসল ডাউনলোড (স্ট্রিম প্রগ্রেস), আসল ডিলিট (`deleteMessage`)। লগইন হয় আপনার আসল টেলিগ্রাম অ্যাকাউন্ট দিয়ে: @BotFather টোকেন → টেলিগ্রামে বটের সাথে Start চাপলেই আপনার ইউজার আইডি ও চ্যাট শনাক্ত হয়। ফাইল জমা হয় আপনার নিজের টেলিগ্রাম চ্যাটে। বিস্তারিত: [`docs/TELEGRAM_API.md`](docs/TELEGRAM_API.md)।

## ✨ ফিচার

- **আসল টেলিগ্রাম লগইন** — @BotFather টোকেন যাচাই (`getMe`) → টেলিগ্রামে Start চাপলে `getUpdates` থেকে আসল ইউজার প্রোফাইল + চ্যাট শনাক্ত; টোকেন/সেশন নেটিভে OS-এনক্রিপ্টেড SecureStore-এ সংরক্ষিত
- **ফোন নম্বর লগইন (MTProto API ID/hash)** — ফোন → টেলিগ্রাম কোড → 2FA; ওয়েবে GramJS, নেটিভে `EXPO_PUBLIC_MT_PROXY_URL` দিলে Node+GramJS প্রক্সি (proxy token support সহ); ফাইল স্বয়ংক্রিয় **TeleCove Vault** private চ্যানেলে (২ GB/ফাইল), ব্যর্থ হলে Saved Messages-এ fallback — [`docs/MTProto_PROXY.md`](docs/MTProto_PROXY.md)
- **A to Z অটো ব্যাকআপ** — ৭ ক্যাটাগরি: ছবি, ভিডিও, অডিও, ডকুমেন্ট, অ্যাপ (APK), কন্টাক্ট, অন্যান্য
- **ব্যাকআপ ইঞ্জিন** — ২টি প্যারালাল আপলোড, লাইভ প্রগ্রেস ও MB/s স্পিড, এরর + রিট্রাই, pause/resume/cancel
- **স্মার্ট শর্ত** — শুধু ওয়াই-ফাই, শুধু চার্জিংয়ের সময়, স্ক্যান শিডিউল (তাত্ক্ষণিক/১৫মি/১ঘণ্টা/দৈনিক), ক্যাটাগরি টগল
- **ম্যানুয়াল ব্যাকআপ** — সব একসাথে বা ক্যাটাগরিভিত্তিক; সীমাবদ্ধতা উপেক্ষা করে চলে
- **ড্রাইভ ম্যানেজার** — ফোল্ডার, সার্চ, সর্ট, মাল্টি-সিলেক্ট (লং-প্রেস), পুল-টু-রিফ্রেশ
- **রিস্টোর ও ডিলিট** — ফাইল ডিটেইল মোডাল থেকে ডিভাইসে ফেরত, ক্লাউড থেকে ডিলিট, t.me লিংক কপি
- **হোম ড্যাশবোর্ড** — স্টোরেজ ডোনাট চার্ট, লাইভ ব্যাকআপ স্ট্যাটাস, কুইক অ্যাকশন
- **অ্যাক্টিভিটি টাইমলাইন** — দিনভিত্তিক গ্রুপিং + ফিল্টার (ব্যাকআপ/রিস্টোর/ডিলিট/সিস্টেম/ত্রুটি)
- **ডার্ক/লাইট/সিস্টেম থিম** — টেলিগ্রাম-অনুপ্রাণিত ডিজাইন
- **আসল ফাইল সোর্স** — ফাইল পিকার (যেকোনো ডিভাইস ফাইল) + ফোল্ডার ওয়াচ (File System Access API, হ্যান্ডেল IndexedDB-তে সেভ → রিলোডের পরেও অটো-ব্যাকআপ চালু); নেটওয়ার্ক/চার্জিং শর্ত আসল সেন্সর থেকে

## 🚀 চালু করুন

```bash
npm install
npx expo start          # Expo Go দিয়ে QR স্ক্যান (Android/iOS)
npx expo start --web    # ব্রাউজারে
```

ফোন লগইন (ঐচ্ছিক প্রক্সি): `API_ID=… API_HASH=… npm run proxy` — বিস্তারিত [`docs/MTProto_PROXY.md`](docs/MTProto_PROXY.md)

লগইন: টেলিগ্রামে [@BotFather](https://t.me/BotFather) → `/newbot` → টোকেন অ্যাপে বসান → যাচাই → টেলিগ্রামে বট খুলে **Start** চাপুন → অ্যাপ নিজে থেকেই আপনার আসল অ্যাকাউন্ট শনাক্ত করে নেবে।

## 🔁 নতুন ক্লাউড/অ্যাকাউন্টে পুনরায় পুশ

কোডবেস অ্যাকাউন্ট-নিরপেক্ষ (অন্য অ্যাকাউন্টের owner/projectId/updates URL নেই — `app.json` থেকেও সরানো হয়েছে)। নতুন remote-এ পুশের কমান্ড ও EAS রি-লিংক: [`docs/GITHUB_GUIDE.md`](docs/GITHUB_GUIDE.md)।

## 📦 APK ডাউনলোড (সরাসরি)

**সর্বশেষ APK:** [github.com/sajjadhossan/Telecove/releases/latest](https://github.com/sajjadhossan/Telecove/releases/latest)

- APK-টি **release build** (JS বান্ডল ভেতরে, Metro ছাড়াই চলে) — ডিবাগ কী দিয়ে signed, তাই ফোনে সরাসরি ইনস্টল করা যায় (Unknown sources / Install unknown apps অনুমতি দিতে হবে)
- Android 7+ এ চলবে; ইনস্টল করার পর অ্যাপের নাম **TeleCove**
- প্রথমবার চালু করে **🤖 বট টোকেন** দিয়ে লগইন করাই সবচেয়ে সহজ (কোনো সার্ভার লাগে না)
- **📱 ফোন নম্বর + api_id/api_hash** দিয়েও সরাসরি লগইন করা যায় — অ্যাপের ভেতরেই MTProto (GramJS), কোনো প্রক্সি/সার্ভার লাগে না; ২ GB/ফাইল ও ব্যক্তিগত `TeleCove Vault`
- চাইলে আলাদা proxy সার্ভারও ব্যবহার করা যায় (web/ডেস্কটপ বা বিকল্প): [`docs/DEPLOY_PROXY.md`](docs/DEPLOY_PROXY.md)

> APK বিল্ড ও রিলিজ স্বয়ংক্রিয়: `.github/workflows/android-apk.yml`। `v*` ট্যাগ push করলে GitHub Release-এ APK যুক্ত হয়:
>
> ```bash
> git tag v1.0.0
> git push origin v1.0.0
> ```

Play Store-এর signed release চাইলে EAS ব্যবহার করুন:

```bash
npm i -g eas-cli && eas login
eas build -p android --profile production   # eas.json-এ preview প্রোফাইল APK দেয়
```

CI-তে EAS চালাতে চাইলে repo secret-এ `EXPO_TOKEN` রেখে `eas build --non-interactive` স্টেপ যোগ করুন।

## 🐙 GitHub-এ আপলোড

```bash
git init
git add .
git commit -m "TeleCove v2.0 — Real Telegram cloud drive"
git branch -M main
git remote add origin https://github.com/<আপনার-ইউজারনেম>/telecove.git
git push -u origin main
```

বিস্তারিত: [`docs/GITHUB_GUIDE.md`](docs/GITHUB_GUIDE.md)

## 🗂️ প্রজেক্ট স্ট্রাকচার

```
├── App.tsx                 # এন্ট্রি: ফন্ট, নেভিগেশন, ট্যাব
├── state/AppContext.tsx    # কেন্দ্রীয় স্টেট + ব্যাকআপ ইঞ্জিন (tick)
├── lib/
│   ├── types.ts            # সব টাইপ
│   ├── telegram.ts         # রিয়েল Bot API ক্লায়েন্ট (XHR/fetch)
│   ├── fileSource.ts       # ফাইল পিকার + ফোল্ডার ওয়াচ + সেন্সর
│   ├── theme.ts            # ডার্ক/লাইট প্যালেট
│   └── format.ts           # বাংলা ফরম্যাটিং + ক্যাটাগরি মেটা
├── components/             # UI কিট, ডোনাট চার্ট, ফাইল রো, কিউ কার্ড
├── screens/                # Welcome/Phone/Otp/Syncing + ৫ ট্যাব + ফোল্ডার/ডিটেইল/গাইড
└── docs/                   # আর্কিটেকচার, Telegram API, GitHub গাইড
```

## 🔌 আসল টেলিগ্রাম API (সারসংক্ষেপ)

| পথ | ফাইল সীমা | যা লাগে |
|---|---|---|
| Bot API | আপলোড ৫০ MB / ডাউনলোড ২০ MB | @BotFather টোকেন + প্রাইভেট চ্যানেল |
| Local Bot API Server | ২০০০ MB | নিজের সার্ভারে telegram-bot-api |
| MTProto (TDLib/GramJS) | ২ GB (Premium ৪ GB), আনলিমিটেড স্টোরেজ | my.telegram.org থেকে api_id/api_hash |

পূর্ণ কোডসহ গাইড: [`docs/TELEGRAM_API.md`](docs/TELEGRAM_API.md) • আর্কিটেকচার: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)

## 🛠️ টেক স্ট্যাক

Expo SDK 57 • React Native 0.86 • React 19 • TypeScript • React Navigation 7 (bottom tabs + native stack) • AsyncStorage • react-native-svg • expo-linear-gradient • expo-clipboard • expo-document-picker • expo-file-system • expo-sharing • expo-network • expo-battery • @expo/vector-icons

## 📄 লাইসেন্স

MIT — বিস্তারিত [LICENSE](LICENSE) ফাইলে
