#!/usr/bin/env node
// ─── TeleCove live credential check ───
// Reads secrets only from env; never prints them. Safe to run before a real login.
//
//   TELEGRAM_BOT_TOKEN=... TELEGRAM_API_ID=... TELEGRAM_API_HASH=... \
//   MT_PROXY_URL=http://127.0.0.1:8082 npm run check:live
//
// This script does NOT call /auth/sendCode, so it never sends an SMS/code.

const mask = (v) => (v ? `${v.slice(0, 4)}…${v.slice(-4)}` : '(unset)');
const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
const apiId = (process.env.TELEGRAM_API_ID || '').trim();
const apiHash = (process.env.TELEGRAM_API_HASH || '').trim();
const proxyUrl = (process.env.MT_PROXY_URL || '').trim().replace(/\/$/, '');

let failed = false;
const ok = (m) => console.log(`✅ ${m}`);
const bad = (m) => {
  failed = true;
  console.log(`❌ ${m}`);
};
const skip = (m) => console.log(`⏭️  ${m}`);

console.log('TeleCove live check (secrets are masked)\n');

// ১) Bot API
if (!botToken) {
  skip('Bot API — TELEGRAM_BOT_TOKEN সেট নেই');
} else {
  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/getMe`);
    const body = await res.json();
    if (body?.ok && body.result?.username) ok(`Bot API — @${body.result.username} (${mask(botToken)})`);
    else bad(`Bot API — ${body?.description || `HTTP ${res.status}`} (${mask(botToken)})`);
  } catch (e) {
    bad(`Bot API — নেটওয়ার্ক ত্রুটি: ${e?.message || e} (${mask(botToken)})`);
  }
}

// ২) MTProto API credentials (format only; no code is sent)
if (!apiId && !apiHash) {
  skip('MTProto API ID/hash — TELEGRAM_API_ID / TELEGRAM_API_HASH সেট নেই');
} else {
  if (!/^\d+$/.test(apiId)) bad(`MTProto API ID — সংখ্যা নয় (${mask(apiId)})`);
  else if (!/^[0-9a-fA-F]{32}$/.test(apiHash)) bad(`MTProto API hash — ৩২ hex অক্ষর নয় (${mask(apiHash)})`);
  else ok(`MTProto API ID/hash — ফরম্যাট ঠিক (${apiId} / ${mask(apiHash)})`);
}

// ৩) Local MTProto proxy
if (!proxyUrl) {
  skip('MTProto proxy — MT_PROXY_URL সেট নেই');
} else {
  try {
    const res = await fetch(`${proxyUrl}/health`);
    const body = await res.json();
    if (!res.ok) bad(`MTProto proxy — HTTP ${res.status}`);
    else if (!body?.mtproto) bad('MTProto proxy — GramJS লোড হয়নি');
    else if (!body?.configured) bad('MTProto proxy — API_ID/API_HASH সার্ভারে সেট নেই');
    else ok(`MTProto proxy — ${proxyUrl} প্রস্তুত`);
  } catch (e) {
    bad(`MTProto proxy — ${proxyUrl} পৌঁছানো যায়নি: ${e?.message || e}`);
  }
}

console.log('\nনোট: ফোন লগইন/আপলোডের আসল E2E টেস্টের জন্য অ্যাপে কোড ও 2FA দিয়ে লগইন করুন।');
process.exit(failed ? 1 : 0);
