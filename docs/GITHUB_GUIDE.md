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


## APK ও Release অটোমেশন

- `.github/workflows/android-apk.yml`: push (main) → `npm ci` → `expo prebuild --platform android` → `gradlew assembleDebug` → APK artifact।
- ট্যাগ `v*` push → Release-এ `TeleCove-<tag>.apk` যুক্ত হয় (softprops/action-gh-release)।
- Android SDK ও Java 17 GitHub-হোস্টেড ubuntu রানারে আগে থেকেই আছে; আলাদা সেটআপ লাগে না।
- debug APK ইনস্টলযোগ্য; Play Store-এর জন্য signed release (EAS production) প্রয়োজন।
- `android/` ফোল্ডার CI-তে prebuild দিয়ে তৈরি হয়, রিপোতে কমিট হয় না (.gitignore)।

## নতুন অ্যাকাউন্ট/ক্লাউডে পুনরায় পুশ

কোডবেস এখন অ্যাকাউন্ট-নিরপেক্ষ: `app.json` থেকে অন্য অ্যাকাউন্টের `owner`, EAS `projectId` ও `updates` URL সরানো হয়েছে; CI ওয়ার্কফ্লো কোনো নির্দিষ্ট ইউজার/রিপোতে বাঁধা নয়।

```bash
# বর্তমান remote দেখুন
git remote -v

# পুরনো remote-এর জায়গায় নতুন ক্লাউড/অ্যাকাউন্টের রিপো বসান
git remote set-url origin https://github.com/<নতুন-ইউজার>/<নতুন-রিপো>.git
git push -u origin main --tags

# অথবা পুরনোটা রেখে দ্বিতীয় remote যোগ করুন
git remote add newcloud https://github.com/<নতুন-ইউজার>/<নতুন-রিপো>.git
git push newcloud main --tags
```

- নতুন রিপোতে push করলেই Actions APK বানাবে (main/master যেকোনো ডিফল্ট ব্রাঞ্চ)।
- নিজের Expo/EAS অ্যাকাউন্ট ব্যবহার করতে চাইলে: `eas init` (নতুন projectId লিংক হবে) অথবা `eas build` প্রথমবার চালালে নিজেই প্রজেক্ট তৈরি করবে।
- টোকেন/পাসওয়ার্ডের বদলে GitHub Personal Access Token বা SSH key ব্যবহার করুন।
