# ফোন-লগইন চালু করা (proxy ডিপ্লয়)

APK-তে **ফোন নম্বর + api_id/api_hash** লগইন এখন সরাসরি কাজ করে (অ্যাপের ভেতরেই MTProto, কোনো সার্ভার লাগে না)।

> এই ডকটি **ঐচ্ছিক**: proxy সার্ভার শুধু তখন দরকার যদি আপনি অ্যাপের বাইরে রাখা
> MTProto সেশন চান (web ডিপ্লয়, একাধিক ডিভাইসে একই সেশন, বা বড় ফাইল হ্যান্ডলিং সার্ভারে)।
> সাধারণ APK ব্যবহারে কিছুই করতে হবে না — নিচের ধাপ শুধু সেই ক্ষেত্রে।

Proxy সার্ভার লাগলে প্রক্রিয়াটি:
(`server/proxy.mjs`)। অ্যাপ সেখানে HTTPS-এ কথা বলে, সার্ভারই Telegram-এর সাথে MTProto
কানেকশন রাখে। সার্ভার ছাড়া APK-তে শুধু **বট টোকেন** লগইন কাজ করে।

---

## ১) Render-এ ফ্রি ডিপ্লয় (কার্ড লাগে না)

1. https://render.com — GitHub দিয়ে sign up করুন।
2. Dashboard → **New → Blueprint** → `sajjadhossan/Telecove` রেপো সিলেক্ট করুন।
3. Render `render.yaml` পড়ে সার্ভিস বানাবে; জিজ্ঞাসা করবে:
   - **API_ID** → my.telegram.org থেকে (number)
   - **API_HASH** → my.telegram.org থেকে (string)
4. **Apply / Create** চাপুন। প্রথম বিল্ড ~২ মিনিট।
5. সার্ভিসের URL কপি করুন — যেমন `https://telecove-proxy.onrender.com`
6. সার্ভিস → **Environment** → `PROXY_TOKEN`-এর value কপি করুন (Render নিজে বানায়)।

## ২) GitHub-এ দুটো secret বসান

রেপো → Settings → Secrets and variables → Actions → **New repository secret**:

| Name | Value |
|---|---|
| `MT_PROXY_URL` | `https://telecove-proxy.onrender.com` (শেষে `/` নয়) |
| `MT_PROXY_TOKEN` | Render-এর `PROXY_TOKEN` |

সেট করার পর আমি APK আবার বিল্ড করলে ফোন-লগইনসহ আসবে (APK-তে URL/টোকেন bake হয়)।

## ৩) যাচাই

```bash
curl -s https://telecove-proxy.onrender.com/health
# {"ok":true,"mtproto":true,"configured":true}
```

`configured:false` মানে API_ID/API_HASH বসেনি।

---

## জরুরি সীমাবদ্ধতা (ফ্রি প্ল্যান)

- ১৫ মিনিট নিষ্ক্রিয় থাকলে সার্ভিস ঘুমায় → পরের রিকোয়েস্টে ~১ মিনিট দেরি।
  `.github/workflows/proxy-keepalive.yml` প্রতি ১০ মিনিটে পিং করে জাগিয়ে রাখে।
- Render মাঝেমধ্যে সার্ভিস রিস্টার্ট করে; ফ্রি প্ল্যানে ডিস্ক ephemeral, তাই
  লগইন-সেশন হারায় → অ্যাপ আবার লগইন চাইতে পারে।
- ৭৫০ instance-ঘণ্টা/মাস — একটানা ৭৩০ ঘণ্টা চলে, শেষদিকে suspend হতে পারে।
- সেশন ফাইল এনক্রিপ্টেড, তবে সার্ভারই Telegram-এর সাথে কথা বলে — এটি E2E নয়।

---

## বিকল্প (সার্ভার/কার্ড না থাকলে): নিজের ফোনেই proxy

AntiGem-এর টার্মিনালে (Node আছে):

```bash
cd <repo>/server
npm install --omit=dev
API_ID=12345 API_HASH=xxxx HOST=127.0.0.1 PORT=8082 node proxy.mjs
```

তারপর APK-টি `EXPO_PUBLIC_MT_PROXY_URL=http://127.0.0.1:8082` দিয়ে বিল্ড করালে
একই ফোনে চলবে। শর্ত: proxy প্রসেস চালু থাকতে হবে (ফোন রিস্টার্ট/অ্যাপ বন্ধ হলে বন্ধ)।
