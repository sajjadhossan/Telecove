// ─── TeleCove MTProto প্রক্সি (Node + GramJS) ───
// ফোন নম্বর → কোড → 2FA পাসওয়ার্ড লগইন এবং Saved Messages ক্লাউড অপারেশন।
// চালান: API_ID=… API_HASH=… node server/proxy.mjs   (my.telegram.org থেকে নিন)
// অ্যাপের সেটিংস/কানেক্ট স্ক্রিনে প্রক্সি ঠিকানা দিন (ডিফল্ট http://localhost:8082)

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Api, TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';

const API_ID = Number(process.env.API_ID || 0);
const API_HASH = process.env.API_HASH || '';
const PORT = Number(process.env.PORT || 8082);
// ডিফল্টে শুধু এই মেশিন থেকে (loopback) — LAN/ইন্টারনেটে খুলতে চাইলে HOST=0.0.0.0 দিন
const HOST = process.env.HOST || '127.0.0.1';
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const SESSIONS_FILE = process.env.SESSIONS_FILE || path.join(path.dirname(new URL(import.meta.url).pathname), 'sessions.json');
const MAX_JSON_BYTES = 1024 * 1024; // ১ MB — auth/delete JSON
const MAX_UPLOAD_BYTES = Math.max(1, Number(process.env.MAX_UPLOAD_MB || 2100)) * 1024 * 1024;
const PROXY_TOKEN = (process.env.PROXY_TOKEN || '').trim();
const PROXY_TOKEN_REQUIRED = PROXY_TOKEN.length > 0;
// Sessions ফাইলে MTProto session string থাকে — চাইলে AES-256-GCM দিয়ে এনক্রিপ্ট করা যায়
const SESSIONS_KEY = (process.env.SESSIONS_ENCRYPTION_KEY || '').trim();

const sessions = new Map(); // sessionId -> { client, user }
const temps = new Map(); // tempId -> client (চলমান লগইন)

function sessionCipherKey() {
  // scrypt দিয়ে পাসফ্রেজ → ৩২-বাইট কী
  return crypto.scryptSync(SESSIONS_KEY, 'telecove:sessions:v1', 32);
}

function encryptSessions(plain) {
  const iv = crypto.randomBytes(12);
  const key = sessionCipherKey();
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return JSON.stringify({
    v: 1,
    alg: 'aes-256-gcm',
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    data: data.toString('base64'),
  });
}

function decryptSessions(raw) {
  const box = JSON.parse(raw);
  if (!box || box.v !== 1) return box; // পুরনো প্লেইন-টেক্সট JSON
  const key = sessionCipherKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(box.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(box.tag, 'base64'));
  const plain = Buffer.concat([decipher.update(Buffer.from(box.data, 'base64')), decipher.final()]);
  return JSON.parse(plain.toString('utf8'));
}

function loadSessions() {
  try {
    const raw = fs.readFileSync(SESSIONS_FILE, 'utf8');
    if (!SESSIONS_KEY && /^\s*\{\s*"v"\s*:\s*1\b/.test(raw)) {
      console.warn('[proxy] ⚠️ সেশন ফাইল এনক্রিপ্টেড, কিন্তু SESSIONS_ENCRYPTION_KEY সেট নেই — সেশন লোড হয়নি।');
      return;
    }
    const parsed = SESSIONS_KEY ? decryptSessions(raw) : JSON.parse(raw);
    for (const [id, rec] of Object.entries(parsed)) {
      const client = new TelegramClient(new StringSession(rec.stringSession), rec.apiId || API_ID, rec.apiHash || API_HASH, { connectionRetries: 2 });
      sessions.set(id, { client, user: rec.user, connected: false });
    }
    console.log(`[proxy] ${sessions.size}টি সেভ করা সেশন লোড হয়েছে`);
    // পুরনো প্লেইন ফাইল থাকলে কী দেওয়া মাত্র এনক্রিপ্ট করে রাখি
    if (SESSIONS_KEY && !/^\s*\{\s*"v"\s*:\s*1\b/.test(raw)) saveSessions();
  } catch (e) {
    if (e?.code !== 'ENOENT') console.warn('[proxy] সেশন ফাইল পড়া যায়নি:', e?.message || e);
  }
}

function saveSessions() {
  const out = {};
  for (const [id, s] of sessions) {
    out[id] = { stringSession: s.client.session.save(), apiId: API_ID, apiHash: API_HASH, user: s.user };
  }
  const plain = JSON.stringify(out);
  const body = SESSIONS_KEY ? encryptSessions(plain) : JSON.stringify(out, null, 2);
  fs.writeFileSync(SESSIONS_FILE, body, { mode: 0o600 });
  try {
    fs.chmodSync(SESSIONS_FILE, 0o600);
  } catch {
    /* Windows/কিছু ফাইলে chmod নেই */
  }
}

async function ensure(s) {
  if (!s.connected) {
    await s.client.connect();
    s.connected = true;
  }
  return s.client;
}

// ─── ব্যক্তিগত Vault চ্যানেল ───
// ফোন-লগইনের পর একবার "TeleCove Vault" নামে private megagroup তৈরি হয়; ফাইল সেখানেই থাকে।
// তৈরি না হলে/আউট হয়ে গেলে সব অপারেশন Saved Messages-এ ফলব্যাক করে।
const VAULT_TITLE = 'TeleCove Vault';
// TELECOVE_VAULT=off দিলে পুরনো আচরণ — সরাসরি Saved Messages
const VAULT_MODE = String(process.env.TELECOVE_VAULT || 'auto').toLowerCase();
const vaultMissUntil = new Map(); // sessionId -> timestamp (FloodWait এড়াতে backoff)

function parseRef(ref) {
  const s = String(ref ?? '').trim();
  const v = /^v:(\d+)$/.exec(s);
  if (v) return { msgId: Number(v[1]), where: 'vault' };
  const m = /^m:(\d+)$/.exec(s);
  if (m) return { msgId: Number(m[1]), where: 'me' };
  return { msgId: Number(s), where: 'me' };
}

async function findVault(client) {
  for (const archived of [false, true]) {
    try {
      const dialogs = await client.getDialogs({ limit: 200, archived });
      for (const d of dialogs) {
        const e = d?.entity;
        if (e && e.className === 'Channel' && e.title === VAULT_TITLE) return e;
      }
    } catch {
      // ডায়ালগ লোড ব্যর্থ — পরের ধাপে/Saved Messages-এ ফলব্যাক
    }
  }
  return null;
}

async function ensureVault(sessionId, s) {
  if (VAULT_MODE === 'off') return null;
  if (s.vault) return s.vault;
  if (Date.now() < (vaultMissUntil.get(sessionId) || 0)) return null;
  try {
    let ch = await findVault(s.client);
    if (!ch) {
      const r = await s.client.invoke(
        new Api.channels.CreateChannel({ title: VAULT_TITLE, about: 'TeleCove personal storage', megagroup: true }),
      );
      ch = (r?.chats || []).find((c) => c?.className === 'Channel') || null;
      if (ch) {
        // খালি চ্যানেল ডায়ালগে সহজে না পাওয়া যেতে পারে — একটি মার্কার বার্তা রাখি
        try {
          await s.client.sendMessage(ch, { message: 'TeleCove Vault — ব্যক্তিগত স্টোরেজ' });
        } catch {
          // মার্কার ব্যর্থ হলেও চ্যানেল ব্যবহার হবে
        }
      }
    }
    if (!ch) throw new Error('vault পাওয়া যায়নি');
    s.vault = ch;
    vaultMissUntil.delete(sessionId);
    return ch;
  } catch (e) {
    // বার বার চেষ্টা করে FloodWait বাড়াব না
    vaultMissUntil.set(sessionId, Date.now() + 10 * 60_000);
    console.warn('[proxy] vault চ্যানেল নিশ্চিত করা যায়নি:', errText(e));
    return null;
  }
}

function originAllowed(origin) {
  if (!origin) return true; // ব্রাউজার নয় (অ্যাপ/curl)
  if (ALLOWED_ORIGINS.includes('*') || ALLOWED_ORIGINS.includes(origin)) return true;
  try {
    const u = new URL(origin);
    return u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '::1';
  } catch {
    return false;
  }
}

function cors(req, res) {
  const origin = req?.headers?.origin;
  if (origin && originAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-File-Name, X-Session-Id, Authorization, X-Proxy-Token');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
}

function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

// ─── সাধারণ রেট-লিমিট (বিশেষ করে auth এন্ডপয়েন্টে SMS/কোড স্প্যাম ঠেকাতে) ───
const hits = new Map();
function rateLimit(req, route, limit = 12, windowMs = 60_000) {
  const ip = req.socket?.remoteAddress || 'unknown';
  const key = `${ip}|${route}`;
  const now = Date.now();
  const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length >= limit) return false;
  arr.push(now);
  hits.set(key, arr);
  if (hits.size > 5000) hits.clear();
  return true;
}

function errText(e) {
  return e?.errorMessage || e?.message || String(e);
}

function readBody(req, maxBytes = MAX_JSON_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > maxBytes) {
        reject(new Error(`অনুরোধ খুব বড় — সর্বোচ্চ ${Math.round(maxBytes / 1024 / 1024)} MB`));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function newClient(sessionString = '') {
  return new TelegramClient(new StringSession(sessionString), API_ID, API_HASH, { connectionRetries: 2 });
}

function finalize(client, res) {
  return (async () => {
    const me = await client.getMe();
    const sessionId = crypto.randomUUID();
    sessions.set(sessionId, { client, user: { id: Number(me.id), firstName: me.firstName || '', username: me.username || '' }, connected: true });
    saveSessions();
    json(res, 200, { sessionId, user: { id: Number(me.id), firstName: me.firstName || '', lastName: me.lastName || '', username: me.username || '' } });
  })();
}

function proxyAuthorized(req) {
  if (!PROXY_TOKEN_REQUIRED) return true;
  const auth = String(req.headers.authorization || '');
  if (auth.toLowerCase().startsWith('bearer ')) {
    const token = auth.slice(7).trim();
    return token.length === PROXY_TOKEN.length && crypto.timingSafeEqual(Buffer.from(token), Buffer.from(PROXY_TOKEN));
  }
  const alt = String(req.headers['x-proxy-token'] || '').trim();
  return alt.length === PROXY_TOKEN.length && crypto.timingSafeEqual(Buffer.from(alt), Buffer.from(PROXY_TOKEN));
}

const server = http.createServer(async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }
  const origin = req.headers.origin;
  if (origin && !originAllowed(origin)) return json(res, 403, { error: 'origin অনুমোদিত নয়' });
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const p = url.pathname;
  if (p !== '/health' && !proxyAuthorized(req)) return json(res, 401, { error: 'proxy token প্রয়োজন বা ভুল' });
  try {
    if (p === '/health') return json(res, 200, { ok: true, mtproto: true, configured: !!(API_ID && API_HASH) });

    if (!API_ID || !API_HASH) return json(res, 500, { error: 'প্রক্সিতে API_ID/API_HASH সেট করা নেই (my.telegram.org থেকে নিন)' });

    if (p === '/auth/sendCode' && req.method === 'POST') {
      if (!rateLimit(req, 'sendCode')) return json(res, 429, { error: 'অনেকবার চেষ্টা — ১ মিনিট পর আবার' });
      const { phone } = JSON.parse((await readBody(req)).toString() || '{}');
      const client = newClient();
      await client.connect();
      const r = await client.sendCode({ apiId: API_ID, apiHash: API_HASH }, phone);
      temps.set(r.phoneCodeHash, client);
      return json(res, 200, { phoneCodeHash: r.phoneCodeHash, timeout: r.timeout || 120 });
    }

    if (p === '/auth/signIn' && req.method === 'POST') {
      if (!rateLimit(req, 'signIn')) return json(res, 429, { error: 'অনেকবার চেষ্টা — ১ মিনিট পর আবার' });
      const { phone, code, phoneCodeHash } = JSON.parse((await readBody(req)).toString() || '{}');
      const client = temps.get(phoneCodeHash) || newClient();
      if (!temps.has(phoneCodeHash)) await client.connect();
      try {
        await client.signIn({ phoneNumber: phone, phoneCodeHash, phoneCode: code });
      } catch (e) {
        if (errText(e).includes('SESSION_PASSWORD_NEEDED')) {
          const tempId = crypto.randomUUID();
          temps.set(tempId, client);
          return json(res, 200, { passwordNeeded: true, tempId });
        }
        throw e;
      }
      temps.delete(phoneCodeHash);
      return await finalize(client, res);
    }

    if (p === '/auth/password' && req.method === 'POST') {
      if (!rateLimit(req, 'password', 8)) return json(res, 429, { error: 'অনেকবার চেষ্টা — ১ মিনিট পর আবার' });
      const { tempId, password } = JSON.parse((await readBody(req)).toString() || '{}');
      const client = temps.get(tempId);
      if (!client) return json(res, 404, { error: 'লগইন সেশনের মেয়াদ শেষ — আবার কোড পাঠান' });
      await client.signInWithPassword({ apiId: API_ID, apiHash: API_HASH }, { password: async () => password, onError: async (e) => { throw e; } });
      temps.delete(tempId);
      return await finalize(client, res);
    }

    // ── ক্লাউড অপারেশন (Saved Messages) ──
    const sessionId = url.searchParams.get('sessionId') || req.headers['x-session-id'];
    const s = sessions.get(sessionId);
    if (!s) return json(res, 401, { error: 'সেশন পাওয়া যায়নি — আবার লগইন করুন' });
    const client = await ensure(s);

    if (p === '/file/upload' && req.method === 'POST') {
      const name = url.searchParams.get('name') || req.headers['x-file-name'] || 'file';
      const buf = await readBody(req, MAX_UPLOAD_BYTES);
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache' });
      try {
        const vault = await ensureVault(sessionId, s);
        const target = vault || 'me';
        const msg = await client.sendFile(target, {
          file: buf,
          fileName: String(name),
          forceDocument: true,
          progressCallback: (sent, total) => {
            const pct = total > 0 ? (Number(sent) / Number(total)) * 100 : 0;
            res.write(`data: ${JSON.stringify({ progress: pct })}\n\n`);
          },
        });
        const ref = vault ? `v:${Number(msg.id)}` : String(Number(msg.id));
        const chatId = vault ? Number(vault.id) : undefined;
        res.write(`data: ${JSON.stringify({ done: true, msgId: Number(msg.id), fileId: ref, chatId, chat: vault ? 'vault' : 'me', size: Number(msg.document?.size || 0) })}\n\n`);
      } catch (e) {
        res.write(`data: ${JSON.stringify({ error: errText(e) })}\n\n`);
      }
      return res.end();
    }

    if (p === '/file/download' && req.method === 'GET') {
      const ref = url.searchParams.get('fileId') || url.searchParams.get('msgId') || '';
      const { msgId, where } = parseRef(ref);
      if (!Number.isFinite(msgId) || msgId <= 0) return json(res, 400, { error: 'ফাইল রেফারেন্স সঠিক নয়' });
      const entity = where === 'vault' ? await ensureVault(sessionId, s) : 'me';
      if (!entity) return json(res, 404, { error: 'TeleCove Vault পাওয়া যায়নি — আবার লগইন বা ইনডেক্স রিফ্রেশ করুন' });
      const msgs = await client.getMessages(entity, { ids: [msgId] });
      const msg = msgs?.[0];
      if (!msg?.media) return json(res, 404, { error: 'মেসেজে ফাইল নেই' });
      const buf = await client.downloadMedia(msg, {});
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': buf.length });
      return res.end(buf);
    }

    if (p === '/file/delete' && req.method === 'POST') {
      const body = JSON.parse((await readBody(req)).toString() || '{}');
      const refs = body.fileIds || body.msgIds || [];
      const groups = { vault: [], me: [] };
      for (const r of refs) {
        const { msgId, where } = parseRef(r);
        if (Number.isFinite(msgId) && msgId > 0) groups[where].push(msgId);
      }
      for (const where of ['vault', 'me']) {
        if (!groups[where].length) continue;
        const entity = where === 'vault' ? await ensureVault(sessionId, s) : 'me';
        if (!entity) continue;
        await client.deleteMessages(entity, groups[where], { revoke: true });
      }
      return json(res, 200, { ok: true });
    }

    if (p === '/file/list' && req.method === 'GET') {
      const limit = Number(url.searchParams.get('limit') || 100);
      const vault = await ensureVault(sessionId, s);
      const sources = [];
      if (vault) sources.push(['vault', vault]);
      sources.push(['me', 'me']);
      const out = [];
      for (const [chat, entity] of sources) {
        const msgs = await client.getMessages(entity, { limit });
        for (const m of msgs) {
          const doc = m.document || m.photo || m.video || m.audio;
          if (!doc) continue;
          const nameAttr = (m.document?.attributes || []).find((a) => a.className === 'DocumentAttributeFilename');
          out.push({
            msgId: Number(m.id),
            fileId: chat === 'vault' ? `v:${Number(m.id)}` : String(Number(m.id)),
            chat,
            chatId: chat === 'vault' ? Number(entity.id) : undefined,
            name: nameAttr?.fileName || `telegram-${m.id}`,
            size: Number(m.document?.size || 0),
            date: Number(m.date) * 1000,
          });
        }
      }
      out.sort((a, b) => b.date - a.date);
      return json(res, 200, { files: out.slice(0, limit) });
    }

    return json(res, 404, { error: 'অজানা এন্ডপয়েন্ট' });
  } catch (e) {
    return json(res, 400, { error: errText(e) });
  }
});

loadSessions();
server.listen(PORT, HOST, () => {
  console.log(`[proxy] TeleCove MTProto প্রক্সি চালু: http://${HOST}:${PORT} (API_ID ${API_ID ? 'সেট আছে' : 'সেট নেই'}, TOKEN ${PROXY_TOKEN_REQUIRED ? 'চালু' : 'বন্ধ'})`);
  if (!PROXY_TOKEN_REQUIRED) {
    console.warn('[proxy] ⚠️ PROXY_TOKEN সেট নেই — localhost ছাড়া ব্যবহার করলে অবশ্যই PROXY_TOKEN দিন।');
  }
  if (HOST !== '127.0.0.1' && HOST !== 'localhost' && HOST !== '::1') {
    console.warn('[proxy] ⚠️ HOST নেটওয়ার্কে খোলা — auth এন্ডপয়েন্টে রেট-লিমিট আছে, তবু বিশ্বস্ত নেটওয়ার্কে চালান।');
  }
});