import { Buffer } from 'buffer';
import type { BotConfig, Session } from './types';
import { AVATAR_COLORS } from './theme';
import { BAKED_API_HASH, BAKED_API_ID } from './buildConfig';
import { directVerifySession } from './mtprotoDirect';
import { mtHealth, mtList } from './mtproto';
import { DEFAULT_API_BASE, getMe } from './telegram';
import { friendlyTgError } from './tgErrors';

// ─── ডিভাইস থেকে ডিভাইসে লগইন হস্তান্তর ───
// ফোন A-তে লগইন করা সেশন/টোকেন এক কোডে (QR + পেস্ট) এনে ফোন B-তে বসানো হয়।
// ⚠️ কোডটি = অ্যাকাউন্টের সম্পূর্ণ চাবি; শুধু নিজের ডিভাইসে ব্যবহার করুন।

const PREFIX = 'TELECOVE1.';

export interface TransferPayload {
  v: 1;
  mode: 'bot' | 'mtproto' | 'direct';
  apiId?: number;
  apiHash?: string;
  sessionString?: string;
  sessionId?: string;
  proxyUrl?: string;
  botToken?: string;
  botConfig?: BotConfig | null;
  name: string;
  username: string;
  userId: number;
  chatId: number;
  botUsername: string;
  apiBase: string;
}

export function encodeTransfer(session: Session, botConfig?: BotConfig | null): string {
  const payload: TransferPayload = {
    v: 1,
    mode: session.mode || 'bot',
    apiId: session.apiId,
    apiHash: session.apiHash,
    sessionString: session.sessionString,
    sessionId: session.sessionId,
    proxyUrl: session.proxyUrl,
    botToken: session.botToken,
    botConfig: botConfig || null,
    name: session.name,
    username: session.username,
    userId: session.userId,
    chatId: session.chatId,
    botUsername: session.botUsername,
    apiBase: session.apiBase || DEFAULT_API_BASE,
  };
  const json = JSON.stringify(payload);
  const b64 = Buffer.from(json, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
  return PREFIX + b64;
}

export function decodeTransfer(code: string): TransferPayload {
  const text = String(code || '').trim().replace(/\s+/g, '');
  if (!text) throw new Error('কোড পেস্ট করুন');
  if (!text.startsWith(PREFIX)) throw new Error('কোডটি চেনা যাচ্ছে না — ফোন A থেকে পুরো কোডটি কপি করুন');
  const b64 = text.slice(PREFIX.length).replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  let data: any;
  try {
    data = JSON.parse(Buffer.from(padded, 'base64').toString('utf8'));
  } catch {
    throw new Error('কোডটি অসম্পূর্ণ বা নষ্ট — আবার কপি করুন');
  }
  if (data?.v !== 1) throw new Error('এই কোডের ভার্সন সমর্থিত নয়');
  if (!['bot', 'mtproto', 'direct'].includes(data.mode)) throw new Error('কোডে লগইনের ধরন নেই');
  if (data.mode === 'direct' && !data.sessionString) throw new Error('কোডে MTProto সেশন নেই');
  if (data.mode === 'direct' && (!data.apiId || !data.apiHash) && !(BAKED_API_ID && BAKED_API_HASH)) {
    throw new Error('কোডে api_id/api_hash নেই — এই বিল্ডে সেগুলো বেক করা নেই');
  }
  if (data.mode === 'mtproto' && (!data.proxyUrl || !data.sessionId)) throw new Error('কোডে প্রক্সি সেশন নেই');
  if (data.mode === 'bot' && !data.botToken) throw new Error('কোডে বট টোকেন নেই');
  return data as TransferPayload;
}

function withTimeout<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(message)), ms)),
  ]);
}

function makeSession(p: TransferPayload, user?: { id?: number; firstName?: string; lastName?: string; username?: string }): Session {
  const name = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || p.name || 'টেলিগ্রাম ইউজার';
  return {
    mode: p.mode,
    proxyUrl: p.proxyUrl,
    sessionId: p.sessionId,
    apiId: p.apiId,
    apiHash: p.apiHash,
    sessionString: p.sessionString,
    name,
    username: user?.username || p.username || '',
    userId: Number(user?.id || p.userId || 0),
    chatId: Number(p.chatId || 0),
    botUsername: p.botUsername || '',
    botToken: p.botToken || '',
    apiBase: p.apiBase || DEFAULT_API_BASE,
    color: AVATAR_COLORS[(name || 'x').length % AVATAR_COLORS.length],
    connectedAt: Date.now(),
  };
}

export interface TransferResult {
  session: Session;
  botConfig?: BotConfig | null;
}

/** কোড যাচাই করে বাস্তব ব্যবহারযোগ্য সেশন ফেরত দেয় (ব্যর্থ হলে বাংলা error) */
export async function verifyTransfer(payload: TransferPayload): Promise<TransferResult> {
  if (payload.mode === 'direct') {
    const apiId = Number(payload.apiId) || BAKED_API_ID;
    const apiHash = (payload.apiHash || BAKED_API_HASH || '').trim();
    if (!apiId || !apiHash) throw new Error('api_id/api_hash পাওয়া যায়নি — ফোন A থেকে আবার কোড তৈরি করুন');
    try {
      const user = await withTimeout(
        directVerifySession({ apiId, apiHash }, String(payload.sessionString)),
        45000,
        'টেলিগ্রাম সেশনে সাড়া দেয়নি — ইন্টারনেট দেখে আবার চেষ্টা করুন',
      );
      return { session: makeSession({ ...payload, apiId, apiHash }, user) };
    } catch (e) {
      throw new Error(friendlyTgError(e, 'সেশন যাচাই ব্যর্থ'));
    }
  }

  if (payload.mode === 'bot') {
    const cfg = {
      token: String(payload.botToken),
      apiBase: (payload.apiBase || DEFAULT_API_BASE).replace(/\/$/, ''),
    };
    try {
      const me = await withTimeout(getMe(cfg), 25000, 'টেলিগ্রাম বটে সাড়া দেয়নি — ইন্টারনেট দেখুন');
      if (!me?.username) throw new Error('বট টোকেনটি বৈধ নয়');
      const saved: BotConfig = payload.botConfig || {
        token: cfg.token,
        chatId: Number(payload.chatId || 0),
        botUsername: me.username,
        apiBase: cfg.apiBase,
      };
      if (!saved.chatId) throw new Error('কোডে চ্যাট আইডি নেই — ফোন A-তে বটে Start করা আছে কিনা দেখুন');
      return { session: makeSession({ ...payload, botUsername: me.username }, me as any), botConfig: { ...saved, token: cfg.token } };
    } catch (e) {
      throw new Error(friendlyTgError(e, 'বট যাচাই ব্যর্থ'));
    }
  }

  // mtproto প্রক্সি
  const proxy = String(payload.proxyUrl || '').replace(/\/$/, '');
  const sessionId = String(payload.sessionId || '');
  if (!proxy || !sessionId) throw new Error('কোডে প্রক্সি তথ্য নেই');
  try {
    const h = await withTimeout(mtHealth(proxy), 15000, 'প্রক্সি সার্ভারে পৌঁছানো যায়নি');
    if (!h?.ok) throw new Error('প্রক্সি সার্ভার সাড়া দেয়নি');
    await withTimeout(mtList({ proxy, sessionId }, 1), 20000, 'প্রক্সি সেশনে সাড়া দেয়নি');
    return { session: makeSession(payload) };
  } catch (e) {
    throw new Error(friendlyTgError(e, 'প্রক্সি সেশন যাচাই ব্যর্থ'));
  }
}
