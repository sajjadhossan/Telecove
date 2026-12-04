import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { TgError } from './telegram';
import { saveRestoredBlob } from './restoreDest';

// ─── অ্যাপ-সাইড MTProto ক্লায়েন্ট: Node+GramJS প্রক্সির সাথে কথা বলে ───
// প্রক্সি ফোন→কোড→2FA লগইন ও Saved Messages ক্লাউড অপারেশন চালায় (server/proxy.mjs)

export interface MtCfg {
  proxy: string;
  sessionId?: string;
}

const PROXY_TOKEN = (process.env.EXPO_PUBLIC_MT_PROXY_TOKEN || '').trim();
const proxyHeaders = (extra: Record<string, string> = {}): Record<string, string> =>
  PROXY_TOKEN ? { ...extra, Authorization: `Bearer ${PROXY_TOKEN}` } : extra;

async function jcall<T = any>(proxy: string, route: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${proxy}${route}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: proxyHeaders({ 'Content-Type': 'application/json' }),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new TgError('প্রক্সিতে পৌঁছানো যায়নি — server/proxy.mjs চালু আছে কিনা দেখুন', 0);
  }
  const j = await res.json().catch(() => null);
  if (!res.ok || j?.error) throw new TgError(j?.error || `প্রক্সি ত্রুটি (HTTP ${res.status})`, res.status);
  return j as T;
}

export function mtHealth(proxy: string): Promise<{ ok: boolean; mtproto?: boolean; configured: boolean }> {
  return jcall(proxy, '/health');
}

export function mtSendCode(proxy: string, phone: string): Promise<{ phoneCodeHash: string; timeout: number }> {
  return jcall(proxy, '/auth/sendCode', { phone });
}

export type SignInResult = { sessionId: string; user: { id: number; firstName: string; lastName?: string; username?: string } } | { passwordNeeded: true; tempId: string };

export function mtSignIn(proxy: string, phone: string, code: string, phoneCodeHash: string): Promise<SignInResult> {
  return jcall(proxy, '/auth/signIn', { phone, code, phoneCodeHash });
}

export function mtPassword(proxy: string, tempId: string, password: string): Promise<{ sessionId: string; user: { id: number; firstName: string; lastName?: string; username?: string } }> {
  return jcall(proxy, '/auth/password', { tempId, password });
}

// আসল আপলোড প্রগ্রেস: প্রক্সির SSE স্ট্রিম (GramJS progressCallback → Telegram)
export async function mtUpload(
  cfg: MtCfg,
  file: { blob?: Blob; uri?: string; name: string; mime: string },
  onProgress: (sent: number, total: number) => void,
  shouldAbort: () => boolean,
): Promise<{ msgId: number; size?: number; fileId: string; chatId?: number }> {
  let blob = file.blob;
  if (!blob && file.uri) blob = await (await fetch(file.uri)).blob();
  if (!blob) throw new TgError('ফাইল পড়া যায়নি', 410);
  const total = blob.size;
  const ctrl = new AbortController();
  const res = await fetch(`${cfg.proxy}/file/upload?sessionId=${encodeURIComponent(cfg.sessionId || '')}&name=${encodeURIComponent(file.name)}`, {
    method: 'POST',
    headers: proxyHeaders(),
    body: blob,
    signal: ctrl.signal,
  });
  if (!res.ok || !res.body) {
    const j = await res.json().catch(() => null);
    throw new TgError(j?.error || `আপলোড ব্যর্থ (HTTP ${res.status})`, res.status);
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let msgId = 0;
  let size: number | undefined;
  let fileId = '';
  let chatId: number | undefined;
  for (;;) {
    if (shouldAbort()) {
      ctrl.abort();
      throw new TgError('__aborted__', 0);
    }
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop() || '';
    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      const ev = JSON.parse(line.slice(6));
      if (ev.error) throw new TgError(ev.error, 400);
      if (typeof ev.progress === 'number') onProgress((ev.progress / 100) * total, total);
      if (ev.done) {
        msgId = ev.msgId;
        if (typeof ev.fileId === 'string' && ev.fileId) fileId = ev.fileId;
        if (typeof ev.chatId === 'number' && ev.chatId !== 0) chatId = ev.chatId;
        if (typeof ev.size === 'number') size = ev.size;
      }
    }
  }
  if (!msgId) throw new TgError('প্রক্সি আপলোড সম্পন্ন করেনি', 500);
  return { msgId, size, fileId: fileId || String(msgId), chatId };
}

export async function mtDownload(
  cfg: MtCfg,
  fileId: string,
  name: string,
  onProgress: (sent: number, total: number) => void,
  shouldAbort: () => boolean,
  policy?: string,
): Promise<{ status: string; name: string }> {
  const url = `${cfg.proxy}/file/download?sessionId=${encodeURIComponent(cfg.sessionId || '')}&fileId=${encodeURIComponent(fileId)}`;
  if (Platform.OS === 'web') {
    const res = await fetch(url, { headers: proxyHeaders() });
    if (!res.ok) {
      const j = await res.json().catch(() => null);
      throw new TgError(j?.error || `ডাউনলোড ব্যর্থ (HTTP ${res.status})`, res.status);
    }
    const total = Number(res.headers.get('content-length')) || 0;
    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    if (reader) {
      for (;;) {
        if (shouldAbort()) throw new TgError('__aborted__', 0);
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.byteLength;
          onProgress(received, total || received);
        }
      }
    }
    const blob = new Blob(chunks as BlobPart[]);
    return await saveRestoredBlob(name, blob, policy || 'overwrite');
  }
  const dest = `${FileSystem.cacheDirectory}${name}`;
  const dl = FileSystem.createDownloadResumable(url, dest, { headers: proxyHeaders() }, (pr) => onProgress(pr.totalBytesWritten, pr.totalBytesExpectedToWrite || pr.totalBytesWritten));
  const result = await dl.downloadAsync();
  if (!result?.uri) throw new TgError('ডাউনলোড সম্পন্ন হয়নি', 500);
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(result.uri);
  return { status: 'written', name };
}

export async function mtDelete(cfg: MtCfg, fileIds: string[]): Promise<void> {
  await jcall(cfg.proxy, '/file/delete', { fileIds });
}

export interface MtFile {
  msgId: number;
  fileId: string;
  chat: 'vault' | 'me';
  chatId?: number;
  name: string;
  size: number;
  date: number;
}

export async function mtList(cfg: MtCfg, limit = 100): Promise<MtFile[]> {
  const r = await jcall<{ files: MtFile[] }>(cfg.proxy, `/file/list?sessionId=${encodeURIComponent(cfg.sessionId || '')}&limit=${limit}`);
  return r.files || [];
}