# MTProto গাইড (ফোন → কোড → 2FA লগইন)

> ✅ **প্রক্সি আর দরকার নেই।** অ্যাপের **ফোন নম্বর লগইন** এখন সম্পূর্ণ অ্যাপের ভেতরেই চলে (GramJS + WebSocket, `wss://*.web.telegram.org`). এন্ড্রয়েড/iOS/ওয়েব — কোথাও কোনো Node সার্ভার বা প্রক্সি চালাতে হবে না। নিচের পুরোনো প্রক্সি অংশ শুধু পুরোনো সেশন/ডেভেলপমেন্ট রেফারেন্সের জন্য রাখা হয়েছে।

অ্যাপের **ফোন নম্বর লগইন মোড** আসল MTProto ব্যবহার করে। নিচের ঐচ্ছিক Node প্রক্সি শুধু পুরোনো `mode: 'mtproto'` সেশন চালাতে ব্যবহৃত হয়।

## চালু করুন

```bash
# ১) my.telegram.org → API development tools → api_id / api_hash নিন
# ২) প্রক্সি চালান
API_ID=123456 API_HASH=abcdef0123456789 npm run proxy
# অথবা: API_ID=… API_HASH=… node server/proxy.mjs
# ডিফল্ট পোর্ট 8082 (PORT env দিয়ে বদলানো যায়)
```

অ্যাপে: লগইন স্ক্রিন → **📱 ফোন নম্বর** ট্যাব → ফোন নম্বর → **কোড পাঠান** → টেলিগ্রাম অ্যাপ/SMS-এর কোড → 2FA চালু থাকলে ক্লাউড পাসওয়ার্ড → লগইন সম্পন্ন।

> ওয়েবে ডিফল্টে ব্রাউজার-সাইড GramJS (সরাসরি MTProto) চলে — প্রক্সি ছাড়াই। নেটিভ বিল্ডেও এখন একই পথ (কোনো প্রক্সি env লাগে না)। পুরোনো সেশন চালাতে চাইলে `EXPO_PUBLIC_MT_PROXY_URL` সেট করা যেত, কিন্তু নতুন লগইনে তা আর ব্যবহার হয় না।

## নিরাপদ ডিফল্ট

প্রক্সি এখন ডিফল্টে শুধু `127.0.0.1`-এ বাঁধে এবং শুধু localhost origin-কে CORS দেয়।

```bash
# localhost-এ নিরাপদ রান (টোকেন সহ সুপারিশকৃত):
PROXY_TOKEN=change-me API_ID=... API_HASH=... npm run proxy

# LAN-এর ফোন থেকে ব্যবহার করতে হলে (শুধু বিশ্বস্ত নেটওয়ার্কে):
HOST=0.0.0.0 PROXY_TOKEN=change-me ALLOWED_ORIGINS=http://192.168.1.10:8081 \
  API_ID=... API_HASH=... npm run proxy

# অ্যাপ বিল্ডে প্রক্সি টোকেন দিতে:
EXPO_PUBLIC_MT_PROXY_URL=http://192.168.1.10:8082 EXPO_PUBLIC_MT_PROXY_TOKEN=change-me npx expo start
```

- `PROXY_TOKEN` সেট থাকলে `/health` ছাড়া সব route-এ `Authorization: Bearer <token>` বা `X-Proxy-Token` লাগবে
- auth এন্ডপয়েন্টে IP-ভিত্তিক রেট-লিমিট আছে (কোড/SMS স্প্যাম ঠেকাতে)
- JSON body ১ MB, আপলোড `MAX_UPLOAD_MB`-এ সীমিত
- `server/sessions.json` `0600` permission-এ লেখা হয় — এটি কখনো কমিট/শেয়ার করবেন না
- চাইলে সেশন ফাইল AES-256-GCM দিয়ে এনক্রিপ্ট করুন: `SESSIONS_ENCRYPTION_KEY=long-passphrase` দিন। পুরনো প্লেইন ফাইল থাকলে কী দেওয়া মাত্রই স্বয়ংক্রিয়ভাবে এনক্রিপ্ট হয়ে যাবে

## এন্ডপয়েন্ট

| রুট | কাজ |
|---|---|
| `GET /health` | প্রক্সি ও কনফিগ অবস্থা |
| `POST /auth/sendCode` | `auth.sendCode` — আসল টেলিগ্রাম কোড |
| `POST /auth/signIn` | `auth.signIn`; 2FA হলে `{passwordNeeded, tempId}` |
| `POST /auth/password` | `auth.checkPassword` (signInWithPassword) |
| `POST /file/upload?sessionId&name` | Vault চ্যানেলে sendFile (না থাকলে Saved Messages); SSE-তে আসল প্রগ্রেস |
| `GET /file/download?sessionId&fileId` | `fileId` = `123` (Saved Messages) বা `v:123` (Vault) |
| `POST /file/delete` | `{ fileIds: ["v:123", "456"] }` — deleteMessages (revoke) |
| `GET /file/list?sessionId&limit` | Vault + Saved Messages ফাইল তালিকা (`fileId`, `chat` সহ) |

## ব্যক্তিগত Vault চ্যানেল

লগইনের পর প্রথম ক্লাউড অপারেশনে প্রক্সি নিজে থেকেই **`TeleCove Vault`** নামে একটি private megagroup তৈরি করে (অথবা আগেরটা খুঁজে নেয়)। নতুন ফাইল ওখানে যায়; তালিকা/ডাউনলোড/ডিলিট `v:<msgId>` রেফারেন্স দিয়ে চলে।

- পুরনো ফাইল Saved Messages-এ (`<msgId>`) থাকলে সেগুলো আগের মতোই পড়া/ডিলিট হয়
- চ্যানেল তৈরি ব্যর্থ হলে (FloodWait/লিমিট) ১০ মিনিট backoff এবং **Saved Messages-এ ফলব্যাক** — কোনো কাজ আটকে যায় না
- বন্ধ করতে: `TELECOVE_VAULT=off` (ডিফল্ট `auto`)
- মনে রাখবেন: Telegram-এ group/channel cloud-based — "secret" নয়; Telegram সার্ভার ডেটা পড়তে পারে। Secret chat শুধু 1:1-এ হয়

## সেশন ও নিরাপত্তা

- সেশন স্ট্রিং `server/sessions.json`-এ `0600` permission-এ সেভ হয় (প্রক্সি রিস্টার্টেও লগইন থাকে) — ফাইলটি গোপন রাখুন, এটি `.gitignore`-এ আছে
- `SESSIONS_ENCRYPTION_KEY` দিলে ফাইলটি AES-256-GCM এনক্রিপ্টেড হয় এবং কী ছাড়া পড়া যায় না
- MTProto সীমা: ২ GB/ফাইল (Premium ৪ GB), আনলিমিটেড স্টোরেজ
- CORS শুধু localhost + `ALLOWED_ORIGINS`-কে অনুমোদন করে; ইন্টারনেটে খুললে SSH tunnel/রিভার্স প্রক্সি + auth যোগ করুন

## অ্যাপ-সাইড কোড

- `lib/mtproto.ts` — প্রক্সি ক্লায়েন্ট (SSE প্রগ্রেস সহ)
- `lib/telegram.ts` — `cfg.proxy` থাকলে সব ক্লাউড কল প্রক্সিতে রাউট হয়
- `screens/ConnectScreen.tsx` — ফোন/কোড/2FA UI