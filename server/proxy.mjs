// ─── TeleCove MTProto প্রক্সি (Node + GramJS) ───
// ফোন নম্বর → কোড → 2FA পাসওয়ার্ড লগইন এবং Saved Messages ক্লাউড অপারেশন।
// চালান: API_ID=… API_HASH=… node server/proxy.mjs   (my.telegram.org থেকে নিন)
// অ্যাপের সেটিংস/কানেক্ট স্ক্রিনে প্রক্সি ঠিকানা দিন (ডিফল্ট http://localhost:8082)

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';

const API_ID = Number(process.env.API_ID || 0);
const API_HASH = process.env.API_HASH || '';
const PORT = Number(process.env.PORT || 8082);
const SESSIONS_FILE = process.env.SESSIONS_FILE || path.join(path.dirname(new URL(import.meta.url).pathname), 'sessions.json');

const sessions = new Map(); // sessionId -> { client, user }
const temps = new Map(); // tempId -> client (চলমান লগইন)

function loadSessions() {
  try {
    const raw = JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf8'));
    for (const [id, rec] of Object.entries(raw)) {
      const client = new TelegramClient(new StringSession(rec.stringSession), rec.apiId, rec.apiHash, { connectionRetries: 2 });
      sessions.set(id, { client, user: rec.user, connected: false });
    }
    console.log(`[proxy] ${sessions.size}টি সেভ করা সেশন লোড হয়েছে`);
  } catch {
    /* প্রথম রান */
  }
}

function saveSessions() {
  const out = {};
  for (const [id, s] of sessions) {
    out[id] = { stringSession: s.client.session.save(), apiId: API_ID, apiHash: API_HASH, user: s.user };
  }
  fs.writeFileSync(SESSIONS_FILE, JSON.stringify(out, null, 2));
}

async function ensure(s) {
  if (!s.connected) {
    await s.client.connect();
    s.connected = true;
  }
  return s.client;
}

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-File-Name, X-Session-Id');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
}

function json(res, code, obj) {
  cors(res);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

function errText(e) {
  return e?.errorMessage || e?.message || String(e);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function newClient(sessionString = '') {
  return new TelegramClient(new StringSession(sessionString), API_ID, API_HASH, { connectionRetries: 2 });
}

function finalize(client, res) {
  const user = client.entity ? null : null;
  return (async () => {
    const me = await client.getMe();
    const sessionId = crypto.randomUUID();
    sessions.set(sessionId, { client, user: { id: Number(me.id), firstName: me.firstName || '', username: me.username || '' }, connected: true });
    saveSessions();
    json(res, 200, { sessionId, user: { id: Number(me.id), firstName: me.firstName || '', lastName: me.lastName || '', username: me.username || '' } });
  })();
}

const server = http.createServer(async (req, res) => {
  cors(res);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const p = url.pathname;
  try {
    if (p === '/health') return json(res, 200, { ok: true, mtproto: true, configured: !!(API_ID && API_HASH) });

    if (!API_ID || !API_HASH) return json(res, 500, { error: 'প্রক্সিতে API_ID/API_HASH সেট করা নেই (my.telegram.org থেকে নিন)' });

    if (p === '/auth/sendCode' && req.method === 'POST') {
      const { phone } = JSON.parse((await readBody(req)).toString() || '{}');
      const client = newClient();
      await client.connect();
      const r = await client.sendCode({ apiId: API_ID, apiHash: API_HASH }, phone);
      temps.set(r.phoneCodeHash, client);
      return json(res, 200, { phoneCodeHash: r.phoneCodeHash, timeout: r.timeout || 120 });
    }

    if (p === '/auth/signIn' && req.method === 'POST') {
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
      const buf = await readBody(req);
      cors(res);
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache' });
      try {
        const msg = await client.sendFile('me', {
          file: buf,
          fileName: String(name),
          forceDocument: true,
          progressCallback: (sent, total) => {
            const pct = total > 0 ? (Number(sent) / Number(total)) * 100 : 0;
            res.write(`data: ${JSON.stringify({ progress: pct })}\n\n`);
          },
        });
        res.write(`data: ${JSON.stringify({ done: true, msgId: Number(msg.id), size: Number(msg.document?.size || 0) })}\n\n`);
      } catch (e) {
        res.write(`data: ${JSON.stringify({ error: errText(e) })}\n\n`);
      }
      return res.end();
    }

    if (p === '/file/download' && req.method === 'GET') {
      const msgId = Number(url.searchParams.get('msgId'));
      const msgs = await client.getMessages('me', { ids: [msgId] });
      const msg = msgs?.[0];
      if (!msg?.media) return json(res, 404, { error: 'মেসেজে ফাইল নেই' });
      const buf = await client.downloadMedia(msg, {});
      cors(res);
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': buf.length });
      return res.end(buf);
    }

    if (p === '/file/delete' && req.method === 'POST') {
      const { msgIds } = JSON.parse((await readBody(req)).toString() || '{}');
      await client.deleteMessages('me', (msgIds || []).map(Number), { revoke: true });
      return json(res, 200, { ok: true });
    }

    if (p === '/file/list' && req.method === 'GET') {
      const limit = Number(url.searchParams.get('limit') || 100);
      const msgs = await client.getMessages('me', { limit });
      const out = [];
      for (const m of msgs) {
        const doc = m.document || m.photo || m.video || m.audio;
        if (!doc) continue;
        const nameAttr = (m.document?.attributes || []).find((a) => a.className === 'DocumentAttributeFilename');
        out.push({ msgId: Number(m.id), name: nameAttr?.fileName || `telegram-${m.id}`, size: Number(m.document?.size || 0), date: Number(m.date) * 1000 });
      }
      return json(res, 200, { files: out });
    }

    return json(res, 404, { error: 'অজানা এন্ডপয়েন্ট' });
  } catch (e) {
    return json(res, 400, { error: errText(e) });
  }
});

loadSessions();
server.listen(PORT, () => console.log(`[proxy] TeleCove MTProto প্রক্সি চালু: http://localhost:${PORT} (API_ID ${API_ID ? 'সেট আছে' : 'সেট নেই'})`));