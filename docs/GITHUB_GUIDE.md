# GitHub-এ আপলোড গাইড (বাংলা)

## ধাপ ১: রিপো তৈরি

1. [github.com](https://github.com) → লগইন → ডান পাশে **+** → **New repository**
2. Repository name: `telecove` (যেকোনো নাম)
3. Public/Private বেছে নিন → **README যোগ করবেন না** (প্রজেক্টে আগে থেকেই আছে) → **Create repository**

## ধাপ ২: লোকাল থেকে পুশ

প্রজেক্ট ফোল্ডারে টার্মিনাল খুলে:

```bash
git init
git add .
git commit -m "TeleCove v2.0 — Real Telegram cloud drive"
git branch -M main
git remote add origin https://github.com/<আপনার-ইউজারনেম>/telecove.git
git push -u origin main
```

> প্রথমবার হলে git পরিচয় সেট করুন:
> ```bash
> git config --global user.name "আপনার নাম"
> git config --global user.email "আপনার-ইমেইল"
> ```

পাসওয়ার্ড চাইলে GitHub-এর **Personal Access Token** দিন (Settings → Developer settings → Tokens)।

## ধাপ ৩: পরের আপডেটগুলো

```bash
git add .
git commit -m "যা বদলেছেন তার বর্ণনা"
git push
```

## কী কী আপলোড হবে না (.gitignore)

- `node_modules/` — বিশাল, `npm install` দিয়ে আবার আসে
- `.expo/`, `dist/`, `web-build/` — বিল্ড আউটপুট
- `.env*.local`, কী/সার্টিফিকেট ফাইল — গোপনীয়তা

## বোনাস: APK বানানো (EAS)

```bash
npm install -g eas-cli
eas login
eas build -p android --profile preview
```

`eas.json` প্রজেক্টে আগে থেকেই আছে। আসল টেলিগ্রাম API যুক্ত করার পর নেটিভ বিল্ডেই পূর্ণ অভিজ্ঞতা পাবেন (docs/TELEGRAM_API.md দেখুন)।
