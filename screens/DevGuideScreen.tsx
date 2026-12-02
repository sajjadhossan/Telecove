import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../state/AppContext';
import { AppHeader, Card, Chip, CodeBlock, Screen, SectionTitle } from '../components/ui';

const GIT_CMDS = `git init
git add .
git commit -m "TeleCove v2.0 — Real Telegram Bot API engine"
git branch -M main
git remote add origin https://github.com/<আপনার-ইউজারনেম>/telecove.git
git push -u origin main`;

const RUN_CMDS = `npm install
npx expo start
# Expo Go অ্যাপ দিয়ে QR স্ক্যান করুন (Android/iOS)
# ওয়েবে: npx expo start --web`;

const LOCAL_API = `# নিজের Local Bot API Server (ফাইল সীমা ২০০০ MB)
docker run -d --name tg-bot-api \\
  -p 8081:8081 \\
  aiogram/telegram-bot-api:latest \\
  --api-id=12345 \\
  --api-hash=your_api_hash \\
  --http-port=8081 --dir=/data

# তারপর অ্যাপের সেটিংস → API সার্ভার-এ দিন:
http://localhost:8081`;

const TREE = `telecove/
├── App.tsx              # নেভিগেশন + ট্যাব + ফন্ট
├── state/AppContext.tsx # ইঞ্জিন: কিউ, অর্কেস্ট্রেশন, সেন্সর
├── lib/
│   ├── telegram.ts      # রিয়েল Bot API ক্লায়েন্ট (XHR/fetch)
│   ├── fileSource.ts    # ফাইল পিকার + ফোল্ডার ওয়াচ + সেন্সর
│   ├── types.ts / theme.ts / format.ts
├── components/          # UI কিট, চার্ট, কিউ কার্ড
├── screens/             # Connect সহ ১১টি স্ক্রিন
└── docs/                # আর্কিটেকচার + API + GitHub গাইড`;

const FLOW = [
  ['লগইন', 'getMe দিয়ে বট টোকেন যাচাই → টেলিগ্রামে Start চাপলে getUpdates থেকে আপনার আসল ইউজার আইডি ও চ্যাট শনাক্ত'],
  ['আপলোড', 'sendDocument (multipart) — XMLHttpRequest-এর upload.onprogress থেকে আসল বাইট-প্রগ্রেস ও MB/s'],
  ['ড্রাইভ', 'প্রতিটি ফাইলের message_id + file_id লোকাল ইনডেক্সে সেভ; ফাইল থাকে আপনার আসল টেলিগ্রাম চ্যাটে'],
  ['রিস্টোর', 'getFile → file_path → স্ট্রিম ডাউনলোড (আসল প্রগ্রেস) → ডিভাইসে সেভ/শেয়ার'],
  ['ডিলিট', 'deleteMessage — টেলিগ্রাম চ্যাট থেকে আসল মেসেজ মুছে যায়'],
  ['অটো ব্যাকআপ', 'File System Access API দিয়ে ফোল্ডার ওয়াচ (হ্যান্ডেল IndexedDB-তে সেভ), শিডিউল অনুযায়ী আসল স্ক্যান'],
  ['শর্ত', 'ওয়াই-ফাই/চার্জিং তথ্য navigator.connection / getBattery (নেটিভে expo-network / expo-battery) থেকে'],
];

export default function DevGuideScreen({ navigation }: any) {
  const c = useTheme();
  return (
    <Screen>
      <AppHeader title="ডেভেলপার গাইড" subtitle="GitHub আপলোড + রিয়েল ইঞ্জিন + Local Bot API" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <SectionTitle title="১. GitHub-এ আপলোড করুন" />
        <Card>
          <Text style={{ color: c.sub, fontSize: 12.5, lineHeight: 19, marginBottom: 12 }}>
            github.com-এ নতুন রিপো খুলুন (যেমন telecove), তারপর প্রজেক্ট ফোল্ডার থেকে এই কমান্ডগুলো চালান। node_modules, dist, .expo এমনিতেই .gitignore-এ বাদ যাবে।
          </Text>
          <CodeBlock code={GIT_CMDS} />
          <Text style={{ color: c.sub, fontSize: 11.5, marginTop: 10, lineHeight: 17 }}>💡 বিস্তারিত বাংলা গাইড: রিপোর docs/GITHUB_GUIDE.md</Text>
        </Card>

        <SectionTitle title="২. লোকালি চালান" style={{ marginTop: 20 }} />
        <Card>
          <CodeBlock code={RUN_CMDS} />
        </Card>

        <SectionTitle title="৩. রিয়েল ইঞ্জিন কীভাবে কাজ করে" style={{ marginTop: 20 }} />
        <Card>
          {FLOW.map(([t, d]) => (
            <View key={t} style={{ flexDirection: 'row', gap: 10, paddingVertical: 8, alignItems: 'flex-start' }}>
              <Ionicons name="flash" size={15} color={c.accent} style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontSize: 13, fontWeight: '700' }}>{t}</Text>
                <Text style={{ color: c.sub, fontSize: 12, marginTop: 2, lineHeight: 17 }}>{d}</Text>
              </View>
            </View>
          ))}
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 12, flexWrap: 'wrap' }}>
            <Chip label="স্টোরেজ: আনলিমিটেড" color={c.success} />
            <Chip label="আপলোড ≤ 50 MB" color={c.accent} />
            <Chip label="ডাউনলোড ≤ 20 MB" color={c.warning} />
            <Chip label="Local Server ≤ 2000 MB" color="#9C6ADE" />
          </View>
          <Text style={{ color: c.sub, fontSize: 11.5, marginTop: 10, lineHeight: 17 }}>এগুলো টেলিগ্রামের নিজের বাস্তব সীমা — অ্যাপ কোনো সিমুলেশন করে না।</Text>
        </Card>

        <SectionTitle title="৪. বড় ফাইলের জন্য Local Bot API Server" style={{ marginTop: 20 }} />
        <Card>
          <Text style={{ color: c.sub, fontSize: 12.5, lineHeight: 19, marginBottom: 12 }}>
            api_id/api_hash নিন my.telegram.org থেকে। নিজের মেশিনে সার্ভার চালিয়ে অ্যাপের সেটিংস → API সার্ভার-এ ঠিকানা বসালেই ২০০০ MB পর্যন্ত আপলোড/ডাউনলোড চলবে।
          </Text>
          <CodeBlock code={LOCAL_API} />
        </Card>

        <SectionTitle title="৫. প্রজেক্ট স্ট্রাকচার" style={{ marginTop: 20 }} />
        <Card>
          <CodeBlock code={TREE} />
        </Card>

        <SectionTitle title="৬. নেটিভ বিল্ডে সম্পূর্ণ ডিভাইস স্ক্যান" style={{ marginTop: 20 }} />
        <Card>
          {[
            ['expo-media-library', 'বাস্তবায়িত: ব্যাকআপ স্ক্রিনে গ্যালারি অটো-স্ক্যান টগল (Android: READ_MEDIA_*)'],
            ['expo-file-system', 'ডকুমেন্ট/APK ফোল্ডার স্ক্যান ও ব্যাকগ্রাউন্ড আপলোড'],
            ['react-native-contacts', 'কন্টাক্ট → .vcf এক্সপোর্ট করে ব্যাকআপ'],
            ['expo-background-task', 'অ্যাপ বন্ধ থাকলেও শিডিউল অনুযায়ী অটো-ব্যাকআপ'],
          ].map(([pkg, desc]) => (
            <View key={pkg} style={{ flexDirection: 'row', gap: 10, paddingVertical: 8, alignItems: 'flex-start' }}>
              <Ionicons name="cube-outline" size={16} color={c.accent} style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontSize: 13, fontWeight: '700', fontFamily: 'monospace' }}>{pkg}</Text>
                <Text style={{ color: c.sub, fontSize: 12, marginTop: 2, lineHeight: 17 }}>{desc}</Text>
              </View>
            </View>
          ))}
          <Text style={{ color: c.sub, fontSize: 11.5, marginTop: 8, lineHeight: 17 }}>ওয়েবে ব্রাউজারের নিরাপত্তা মডেলের কারণে ফাইল পিকার + ফোল্ডার ওয়াচই আসল ডিভাইস অ্যাক্সেসের পথ।</Text>
        </Card>
      </ScrollView>
    </Screen>
  );
}