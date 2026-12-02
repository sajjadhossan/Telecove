# MTProto প্রক্সি গাইড (ফোন → কোড → 2FA লগইন)

অ্যাপের **ফোন নম্বর লগইন মোড** আসল MTProto ব্যবহার করে — Node + GramJS প্রক্সির মাধ্যমে, যাতে ওয়েব বিল্ডেও চলে। প্রক্সি শুধু আপনার নিজের মেশিনে চলে; টেলিগ্রামের সাথে কথা বলে শুধু প্রক্সি।

## চালু করুন

```bash
# ১) my.telegram.org → API development tools → api_id / api_hash নিন
# ২) প্রক্সি চালান
API_ID=123456 API_HASH=abcdef0123456789 npm run proxy
# অথবা: API_ID=… API_HASH=… node server/proxy.mjs
# ডিফল্ট পোর্ট 8082 (PORT env দিয়ে বদলানো যায়)
```

অ্যাপে: লগইন স্ক্রিন → **📱 ফোন নম্বর** ট্যাব → প্রক্সি ঠিকানা (ডিফল্ট `http://localhost:8082`) → ফোন নম্বর → **কোড পাঠান** → টেলিগ্রাম অ্যাপ/SMS-এর কোড → 2FA চালু থাকলে ক্লাউড পাসওয়ার্ড → লগইন সম্পন্ন।

## এন্ডপয়েন্ট

| রুট | কাজ |
|---|---|
| `GET /health` | প্রক্সি ও কনফিগ অবস্থা |
| `POST /auth/sendCode` | `auth.sendCode` — আসল টেলিগ্রাম কোড |
| `POST /auth/signIn` | `auth.signIn`; 2FA হলে `{passwordNeeded, tempId}` |
| `POST /auth/password` | `auth.checkPassword` (signInWithPassword) |
| `POST /file/upload?sessionId&name` | Saved Messages-এ sendFile; SSE-তে আসল প্রগ্রেস |
| `GET /file/download?sessionId&msgId` | downloadMedia → স্ট্রিম |
| `POST /file/delete` | deleteMessages (revoke) |
| `GET /file/list?sessionId&limit` | Saved Messages ফাইল তালিকা |

## সেশন ও নিরাপত্তা

- সেশন স্ট্রিং `server/sessions.json`-এ সেভ হয় (প্রক্সি রিস্টার্টেও লগইন থাকে) — ফাইলটি গোপন রাখুন, `.gitignore`-এ যুক্ত করা উচিত
- MTProto সীমা: ২ GB/ফাইল (Premium ৪ GB), আনলিমিটেড স্টোরেজ
- প্রক্সি CORS খোলা রাখে শুধু লোকাল ব্যবহারের জন্য; পাবলিক সার্ভারে চালালে auth টোকেন/ফায়ারওয়াল যুক্ত করুন

## অ্যাপ-সাইড কোড

- `lib/mtproto.ts` — প্রক্সি ক্লায়েন্ট (SSE প্রগ্রেস সহ)
- `lib/telegram.ts` — `cfg.proxy` থাকলে সব ক্লাউড কল প্রক্সিতে রাউট হয়
- `screens/ConnectScreen.tsx` — ফোন/কোড/2FA UI