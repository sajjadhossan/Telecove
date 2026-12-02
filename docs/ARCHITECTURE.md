# আর্কিটেকচার — টেলিকোভ v2 (রিয়েল ইঞ্জিন)

## মূল ধারণা

একক `useReducer` স্টেট + প্রতি ৪০০ms-এ `TICK` + আলাদা অর্কেস্ট্রেশন effect = পুরো ব্যাকআপ ইঞ্জিন। সব নেটওয়ার্ক কল আসল টেলিগ্রাম Bot API-তে যায় (`lib/telegram.ts`)। লোকাল ইনডেক্স ও সেশন AsyncStorage-এ (`telecove:v2`, পুরনো কী থেকে মাইগ্রেশনসহ), ফোল্ডার-ওয়াচ হ্যান্ডেল IndexedDB-তে সেভ হয়।

## স্টেট শেপ (lib/types.ts)

- `session` — আসল টেলিগ্রাম পরিচয়: userId, chatId, botUsername, botToken, apiBase
- `sources: SourceFile[]` — ডিভাইসের আসল ফাইল: পিকার থেকে (`pick`) বা ওয়াচ-ফোল্ডার থেকে (`watch`); File/blob হ্যান্ডেল মেমরিতে (`lib/fileSource.ts`)
- `cloud: CloudFile[]` — টেলিগ্রামে আপলোড হওয়া ফাইল: আসল `msgId` + `fileId`
- `queue: QueueItem[]` — ট্রান্সফার কিউ; প্রগ্রেস ও স্পিড আসল বাইট-ইভেন্ট থেকে
- `activity` — সর্বোচ্চ ২৫০টি আসল ঘটনার লগ
- `env` — আসল নেটওয়ার্ক/চার্জিং সেন্সর রিডিং (১৫s পরপর)
- `watchName`, `deletePending`, `settings`, `deletedIds`

## অর্কেস্ট্রেশন (state/AppContext.tsx)

1. **টিক (400ms):** টোস্ট TTL, done-prune, waiting→queued (শর্ত মিললে), স্ক্যান কাউন্টডাউন
2. **স্ক্যান effect:** কাউন্টডাউন শূন্য হলে ওয়াচ-ফোল্ডার রিকার্সিভ স্ক্যান → নতুন ফাইল `REGISTER_FILES(auto)` → কিউ
3. **ট্রান্সফার effect:** সর্বোচ্চ ২ প্যারালাল স্লট; queued আইটেমে `ITEM_START` → `uploadFile()` (XHR upload.onprogress) বা `downloadFile()` (fetch stream) → `ITEM_PROGRESS` / `ITEM_DONE` / `ITEM_ERROR`; pause/cancel সিগন্যাল abort চেক দিয়ে লাইভ ট্রান্সফারে পৌঁছায়
4. **ডিলিট effect:** `DELETE_FILES` → প্রতিটির জন্য আসল `deleteMessage` → `DELETE_DONE`
5. **সেন্সর effect:** `readEnv()` — ওয়েবে navigator.connection/getBattery, নেটিভে expo-network/expo-battery
6. **নোটিফিকেশন effect:** backup done হলে ওয়েব Notification API (অনুমতিসাপেক্ষ)

## শর্ত বাস্তবায়ন

- `wifiOnly` + env.network === 'cellular' → waiting ('ওয়াই-ফাইয়ের অপেক্ষায়')
- `chargingOnly` + env.charging === false → waiting
- ম্যানুয়াল ব্যাকআপ ও রিস্টোর শর্ত উপেক্ষা করে
- সেন্সর তথ্য না থাকলে (unknown) আটকায় না

## নেভিগেশন

- Root native-stack: সেশন না থাকলে Welcome → Connect (টোকেন → Start লিংক + পোলিং) → Syncing; থাকলে Main (৫ ট্যাব) + Folder + FileDetail (modal) + DevGuide

## ওয়েব বনাম নেটিভ

- ওয়েব: ফাইল পিকার + File System Access API ফোল্ডার ওয়াচ; ডাউনলোড = ব্রাউজার সেভ
- নেটিভ: expo-document-picker uri → XHR multipart; ডাউনলোড = expo-file-system + expo-sharing
- সম্পূর্ণ গ্যালারি স্ক্যানের জন্য নেটিভে expo-media-library যুক্ত করার পথ DevGuide-এ বর্ণিত
