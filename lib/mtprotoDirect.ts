// ─── সরাসরি MTProto (GramJS + WebSocket) — web ও Android/iOS দুই জায়গায় ───
// রানটাইম (Buffer/crypto/WebSocket) আগে ইনস্টল করতে হবে, তাই এই import সবার আগে।
import { mtprotoClientParams } from './mtprotoRuntime';
import { Api, TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions/StringSession';
import { CustomFile } from 'telegram/client/uploads';
import { File as FsFile } from 'expo-file-system';
import { Buffer } from 'buffer';
import type { ApiCreds } from './apiCreds';
import { saveRestoredBlob } from './restoreDest';

// API আইডি/হ্যাশ একবার ক্যাপচার হলে আর কোনো সেটআপ লাগে না — কোনো প্রক্সি সার্ভারও নয়।

const clients = new Map<string, TelegramClient>();
const pending = new Map<string, TelegramClient>();

// ─── ব্যক্তিগত vault চ্যানেল (Saved Messages-এর পাশাপাশি) ───
// চ্যানেল না পাওয়া গেলে/তৈরি না হলে সব অপারেশন Saved Messages-এ ফলব্যাক করে।
const VAULT_TITLE = 'TeleCove Vault';
// EXPO_PUBLIC_TELECOVE_VAULT=off দিলে পুরনো আচরণ — সরাসরি Saved Messages
const VAULT_MODE = String(process.env.EXPO_PUBLIC_TELECOVE_VAULT || 'auto').toLowerCase();
const vaults = new Map<string, any>();
const vaultTasks = new Map<string, Promise<any | null>>();
const vaultFailAt = new Map<string, number>();

function newClient(creds: ApiCreds, sessionString = ''): TelegramClient {
  return new TelegramClient(new StringSession(sessionString), creds.apiId, creds.apiHash, {
    ...mtprotoClientParams,
    connectionRetries: 3,
    requestRetries: 3,
    autoReconnect: true,
    retryDelay: 1000,
  } as any);
}

async function connected(client: TelegramClient): Promise<TelegramClient> {
  if (!client.connected) await client.connect();
  return client;
}

async function findVault(client: TelegramClient): Promise<any | null> {
  for (const archived of [false, true]) {
    try {
      const dialogs: any[] = await client.getDialogs({ limit: 200, archived });
      for (const d of dialogs) {
        const e: any = d?.entity;
        if (e && e.className === 'Channel' && e.title === VAULT_TITLE) return e;
      }
    } catch {
      // ডায়ালগ লোড ব্যর্থ — পরের ধাপে/Saved Messages-এ ফলব্যাক
    }
  }
  return null;
}

async function ensureVault(client: TelegramClient, sessionString: string): Promise<any | null> {
  if (VAULT_MODE === 'off') return null;
  const cached = vaults.get(sessionString);
  if (cached) return cached;
  const running = vaultTasks.get(sessionString);
  if (running) return running;
  if (Date.now() < (vaultFailAt.get(sessionString) || 0)) return null;

  const task = (async () => {
    try {
      let ch = await findVault(client);
      if (!ch) {
        const r: any = await client.invoke(
          new Api.channels.CreateChannel({
            title: VAULT_TITLE,
            about: 'TeleCove personal storage',
            megagroup: true,
          }),
        );
        ch = (r?.chats || []).find((c: any) => c?.className === 'Channel') || null;
        if (ch) {
          // খালি চ্যানেল ডায়ালগ-লিস্টে না-ও দেখা যেতে পারে — একটি মার্কার বার্তা রাখি
          try {
            await client.sendMessage(ch, { message: 'TeleCove Vault — ব্যক্তিগত স্টোরেজ' });
          } catch {
            // মার্কার ব্যর্থ হলেও চ্যানেল ব্যবহার হবে
          }
        }
      }
      if (!ch) throw new Error('vault পাওয়া যায়নি');
      vaults.set(sessionString, ch);
      vaultFailAt.delete(sessionString);
      return ch;
    } catch {
      // ১০ মিনিট backoff — বার বার চ্যানেল তৈরির চেষ্টা করে FloodWait বাড়াব না
      vaultFailAt.set(sessionString, Date.now() + 10 * 60_000);
      return null;
    } finally {
      vaultTasks.delete(sessionString);
    }
  })();
  vaultTasks.set(sessionString, task);
  return task;
}

function parseRef(ref: string | number): { msgId: number; where: 'vault' | 'me' } {
  if (typeof ref === 'string') {
    const v = /^v:(\d+)$/.exec(ref);
    if (v) return { msgId: Number(v[1]), where: 'vault' };
    const m = /^m:(\d+)$/.exec(ref);
    if (m) return { msgId: Number(m[1]), where: 'me' };
  }
  return { msgId: Number(ref), where: 'me' };
}

export async function directSendCode(creds: ApiCreds, phone: string): Promise<{ phoneCodeHash: string }> {
  const client = newClient(creds);
  await connected(client);
  const r = await client.sendCode({ apiId: creds.apiId, apiHash: creds.apiHash }, phone);
  pending.set(r.phoneCodeHash, client);
  return { phoneCodeHash: r.phoneCodeHash };
}

export interface DirectUser {
  id: number;
  firstName: string;
  lastName?: string;
  username?: string;
}

async function finalize(client: TelegramClient): Promise<{ sessionString: string; user: DirectUser }> {
  const me: any = await client.getMe();
  const sessionString = client.session.save() as unknown as string;
  clients.set(sessionString, client);
  // লগইনের পর ব্যক্তিগত vault চ্যানেল নিশ্চিত করি (ব্যর্থ হলে Saved Messages-ই থাকবে)
  void ensureVault(client, sessionString);
  return {
    sessionString,
    user: { id: Number(me.id), firstName: me.firstName || '', lastName: me.lastName || '', username: me.username || '' },
  };
}

export async function directSignIn(creds: ApiCreds, phone: string, code: string, hash: string): Promise<{ sessionString: string; user: DirectUser } | { passwordNeeded: true; tempId: string }> {
  const client = pending.get(hash) || newClient(creds);
  await connected(client);
  try {
    await client.invoke(new Api.auth.SignIn({ phoneNumber: phone, phoneCodeHash: hash, phoneCode: code }));
  } catch (e: any) {
    if (String(e?.message || e).includes('SESSION_PASSWORD_NEEDED')) {
      pending.set(hash, client);
      return { passwordNeeded: true, tempId: hash };
    }
    throw e;
  }
  pending.delete(hash);
  return finalize(client);
}

export async function directPassword(creds: ApiCreds, tempId: string, password: string): Promise<{ sessionString: string; user: DirectUser }> {
  const client = pending.get(tempId);
  if (!client) throw new Error('লগইন সেশনের মেয়াদ শেষ — আবার কোড পাঠান');
  await client.signInWithPassword(
    { apiId: creds.apiId, apiHash: creds.apiHash },
    { password: async () => password, onError: async (e: any) => { throw e; } },
  );
  pending.delete(tempId);
  return finalize(client);
}

async function sessionClient(creds: ApiCreds, sessionString: string): Promise<TelegramClient> {
  let c = clients.get(sessionString);
  if (!c) {
    c = newClient(creds, sessionString);
    clients.set(sessionString, c);
  }
  return connected(c);
}

/** অন্য ডিভাইস থেকে আনা সেশন বৈধ কিনা যাচাই (getMe) — ট্রান্সফার ইমপোর্টে ব্যবহৃত */
export async function directVerifySession(creds: ApiCreds, sessionString: string): Promise<DirectUser> {
  const client = await sessionClient(creds, sessionString);
  const me: any = await client.getMe();
  if (!me?.id) throw new Error('সেশনটি বৈধ নয় — আবার লগইন করুন');
  return { id: Number(me.id), firstName: me.firstName || '', lastName: me.lastName || '', username: me.username || '' };
}

export interface DirectUploadInput {
  blob?: Blob;
  uri?: string;
  name: string;
  mime: string;
  size?: number;
}

// গ্যালারি/ডিভাইস স্ক্যানে শুধু uri থাকে — GramJS-এর জন্য CustomFile বানাই।
// outputPath হিসেবে আসল uri দিলে GramJS নিজেই ৫১২KB-১MB টুকরোয় পড়ে আপলোড করে
// (বড় ভিডিওতে পুরো ফাইল মেমরিতে লোড হয় না)। fs শিম দেখুন: shims/fs.js
async function makeCustomFile(input: DirectUploadInput): Promise<CustomFile> {
  if (input.blob) {
    const bytes = Buffer.from(await input.blob.arrayBuffer());
    return new CustomFile(input.name, input.blob.size, '', bytes);
  }
  if (input.uri) {
    let size = input.size || 0;
    if (!size) {
      try {
        size = new FsFile(input.uri).size || 0;
      } catch {
        size = 0;
      }
    }
    // কিছু content:// URI সাইজ দেয় না — ছোট ফাইল হলে একবার পড়ে নিই
    if (!size) {
      try {
        const bytes = await new FsFile(input.uri).bytes();
        if (bytes.length) return new CustomFile(input.name, bytes.length, '', Buffer.from(bytes));
      } catch {
        // নিচে এরর দিই
      }
    }
    if (!size) throw new Error('ফাইলের আকার পাওয়া যায়নি — ফাইলটি আবার বাছাই করুন');
    return new CustomFile(input.name, size, input.uri);
  }
  throw new Error('ফাইল পড়া যায়নি — আবার বাছাই করুন');
}

export async function directUpload(creds: ApiCreds, sessionString: string, input: DirectUploadInput, onProgress: (sent: number, total: number) => void, shouldAbort: () => boolean): Promise<{ msgId: number; size: number; chat: 'vault' | 'me'; fileId: string; chatId?: number }> {
  const client = await sessionClient(creds, sessionString);
  const vault = await ensureVault(client, sessionString);
  const target = vault || 'me';
  const file = await makeCustomFile(input);
  const msg: any = await client.sendFile(target, {
    file,
    forceDocument: true,
    attributes: [new Api.DocumentAttributeFilename({ fileName: input.name })],
    progressCallback: (...args: any[]) => {
      if (shouldAbort()) throw new Error('__aborted__');
      onProgress(Number(args[0]), Number(args[1] ?? file.size));
    },
  });
  const msgId = Number(msg.id);
  return {
    msgId,
    size: Number(msg.document?.size || file.size),
    chat: vault ? 'vault' : 'me',
    fileId: vault ? `v:${msgId}` : String(msgId),
    chatId: vault ? Number((vault as any).id) : undefined,
  };
}

export async function directDownload(creds: ApiCreds, sessionString: string, ref: string | number, name: string, onProgress: (sent: number, total: number) => void, shouldAbort: () => boolean, policy?: string): Promise<{ status: string; name: string }> {
  const client = await sessionClient(creds, sessionString);
  const { msgId, where } = parseRef(ref);
  const entity = where === 'vault' ? await ensureVault(client, sessionString) : 'me';
  if (!entity) throw new Error('TeleCove Vault পাওয়া যায়নি — আবার লগইন বা ইনডেক্স রিফ্রেশ করুন');
  const msgs: any = await client.getMessages(entity, { ids: [msgId] });
  const msg = msgs?.[0];
  if (!msg?.media) throw new Error('মেসেজে ফাইল নেই');
  const buf: any = await client.downloadMedia(msg, {
    progressCallback: (...args: any[]) => {
      if (shouldAbort()) throw new Error('__aborted__');
      onProgress(Number(args[0]), Number(args[1] ?? args[0]));
    },
  });
  const blob = new Blob([buf]);
  return saveRestoredBlob(name, blob, policy || 'overwrite');
}

export async function directDelete(creds: ApiCreds, sessionString: string, refs: (string | number)[]): Promise<void> {
  const client = await sessionClient(creds, sessionString);
  const groups: Record<'vault' | 'me', number[]> = { vault: [], me: [] };
  for (const r of refs) {
    const { msgId, where } = parseRef(r);
    if (Number.isFinite(msgId)) groups[where].push(msgId);
  }
  for (const where of ['vault', 'me'] as const) {
    if (!groups[where].length) continue;
    const entity = where === 'vault' ? await ensureVault(client, sessionString) : 'me';
    if (!entity) continue;
    await client.deleteMessages(entity, groups[where], { revoke: true });
  }
}

export async function directList(creds: ApiCreds, sessionString: string, limit = 100): Promise<{ msgId: number; name: string; size: number; date: number; fileId: string; chat: 'vault' | 'me'; chatId?: number }[]> {
  const client = await sessionClient(creds, sessionString);
  const vault = await ensureVault(client, sessionString);
  const sources: ['vault' | 'me', any][] = [];
  if (vault) sources.push(['vault', vault]);
  sources.push(['me', 'me']);

  const out: { msgId: number; name: string; size: number; date: number; fileId: string; chat: 'vault' | 'me'; chatId?: number }[] = [];
  for (const [chat, entity] of sources) {
    const msgs: any = await client.getMessages(entity, { limit });
    for (const m of msgs) {
      if (!m.document && !m.photo && !m.video && !m.audio) continue;
      const nameAttr = (m.document?.attributes || []).find((a: any) => a.className === 'DocumentAttributeFilename');
      const msgId = Number(m.id);
      out.push({
        msgId,
        name: nameAttr?.fileName || `telegram-${m.id}`,
        size: Number(m.document?.size || 0),
        date: Number(m.date) * 1000,
        fileId: chat === 'vault' ? `v:${msgId}` : String(msgId),
        chat,
        chatId: chat === 'vault' ? Number((entity as any).id) : undefined,
      });
    }
  }
  out.sort((a, b) => b.date - a.date);
  return out.slice(0, limit);
}
