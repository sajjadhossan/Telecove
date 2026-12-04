import { Api, TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions';
import type { ApiCreds } from './apiCreds';
import { saveRestoredBlob } from './restoreDest';

// ─── প্রক্সি ছাড়া সরাসরি ব্রাউজারে MTProto (GramJS WebSocket) ───
// API আইডি/হ্যাশ একবার ক্যাপচার হলে আর কোনো সেটআপ লাগে না।

const clients = new Map<string, TelegramClient>();
const pending = new Map<string, TelegramClient>();

function newClient(creds: ApiCreds, sessionString = ''): TelegramClient {
  return new TelegramClient(new StringSession(sessionString), creds.apiId, creds.apiHash, {
    connectionRetries: 3,
    useWSS: true,
    autoReconnect: false,
    retryDelay: 1000,
  });
}

async function connected(client: TelegramClient): Promise<TelegramClient> {
  if (!client.connected) await client.connect();
  return client;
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

export async function directUpload(creds: ApiCreds, sessionString: string, blob: Blob, name: string, onProgress: (sent: number, total: number) => void, shouldAbort: () => boolean): Promise<{ msgId: number; size: number }> {
  const client = await sessionClient(creds, sessionString);
  const msg: any = await client.sendFile('me', {
    file: blob,
    forceDocument: true,
    attributes: [new Api.DocumentAttributeFilename({ fileName: name })],
    progressCallback: (...args: any[]) => {
      if (shouldAbort()) throw new Error('__aborted__');
      onProgress(Number(args[0]), Number(args[1] ?? blob.size));
    },
  });
  return { msgId: Number(msg.id), size: Number(msg.document?.size || blob.size) };
}

export async function directDownload(creds: ApiCreds, sessionString: string, msgId: number, name: string, onProgress: (sent: number, total: number) => void, shouldAbort: () => boolean, policy?: string): Promise<{ status: string; name: string }> {
  const client = await sessionClient(creds, sessionString);
  const msgs: any = await client.getMessages('me', { ids: [msgId] });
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

export async function directDelete(creds: ApiCreds, sessionString: string, msgIds: number[]): Promise<void> {
  const client = await sessionClient(creds, sessionString);
  await client.deleteMessages('me', msgIds, { revoke: true });
}

export async function directList(creds: ApiCreds, sessionString: string, limit = 100): Promise<{ msgId: number; name: string; size: number; date: number }[]> {
  const client = await sessionClient(creds, sessionString);
  const msgs: any = await client.getMessages('me', { limit });
  const out: { msgId: number; name: string; size: number; date: number }[] = [];
  for (const m of msgs) {
    if (!m.document && !m.photo && !m.video && !m.audio) continue;
    const nameAttr = (m.document?.attributes || []).find((a: any) => a.className === 'DocumentAttributeFilename');
    out.push({ msgId: Number(m.id), name: nameAttr?.fileName || `telegram-${m.id}`, size: Number(m.document?.size || 0), date: Number(m.date) * 1000 });
  }
  return out;
}