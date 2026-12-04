import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { mtUpload, mtDownload, mtDelete } from './mtproto';
import { saveRestoredBlob } from './restoreDest';

// ═══════════════════════════════════════════════════════════════════
//  রিয়েল টেলিগ্রাম ইঞ্জিন — Bot API (api.telegram.org)
// ═══════════════════════════════════════════════════════════════════
//  সব কল আসল টেলিগ্রাম সার্ভারে যায়। ফাইল জমা হয় ইউজারের আসল
//  টেলিগ্রাম চ্যাটে (বটের সাথে প্রাইভেট চ্যাট = আনলিমিটেড ক্লাউড)।
//  আপলোড প্রগ্রেস = XMLHttpRequest-এর আসল upload.onprogress বাইট।
//  ডাউনলোড প্রগ্রেস = fetch stream-এর আসল পড়া বাইট।
//
//  বাস্তব সীমা (টেলিগ্রামের নিজের):
//   • api.telegram.org      → আপলোড ≤ 50 MB, ডাউনলোড ≤ 20 MB
//   • Local Bot API Server  → আপলোড/ডাউনলোড ≤ 2000 MB
//  সেটিংসে apiBase বদলে নিজের সার্ভার বসালে বড় ফাইলও চলবে।
// ═══════════════════════════════════════════════════════════════════

export const DEFAULT_API_BASE = 'https://api.telegram.org';
export const MAX_CONCURRENT_UPLOADS = 2;

export const TELEGRAM_LIMITS = {
  storage: 'আনলিমিটেড',
  botUploadMax: '50 MB',
  botDownloadMax: '20 MB',
  localBotApiMax: '2000 MB',
};

export interface TgConfig {
  token: string;
  apiBase: string;
  proxy?: string; // MTProto মোড: Node+GramJS প্রক্সি
  sessionId?: string;
}

export class TgError extends Error {
  code: number;
  constructor(description: string, code: number) {
    super(description);
    this.code = code;
  }
}

async function call<T = any>(cfg: TgConfig, method: string, params?: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${cfg.apiBase}/bot${cfg.token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params || {}),
  });
  const json = await res.json().catch(() => null);
  if (!json || json.ok !== true) {
    throw new TgError(json?.description || `টেলিগ্রাম সার্ভার সাড়া দেয়নি (HTTP ${res.status})`, json?.error_code || res.status);
  }
  return json.result as T;
}

export function isLocalServer(cfg: TgConfig): boolean {
  return !/api\.telegram\.org/i.test(cfg.apiBase);
}

export async function getMe(cfg: TgConfig): Promise<{ id: number; username: string; first_name: string }> {
  return call(cfg, 'getMe');
}

export async function getUpdates(cfg: TgConfig, offset?: number, timeout = 0): Promise<any[]> {
  return call(cfg, 'getUpdates', { offset, timeout, allowed_updates: ['message'] });
}

export async function deleteMessage(cfg: TgConfig, chatId: number, messageId: number, ref?: string): Promise<void> {
  if (cfg.proxy) return mtDelete({ proxy: cfg.proxy, sessionId: cfg.sessionId }, [ref || String(messageId)]);
  await call(cfg, 'deleteMessage', { chat_id: chatId, message_id: messageId });
}

export async function getFilePath(cfg: TgConfig, fileId: string): Promise<string> {
  const r = await call<{ file_path?: string }>(cfg, 'getFile', { file_id: fileId });
  if (!r.file_path) throw new TgError('টেলিগ্রাম থেকে ফাইল পাথ পাওয়া যায়নি', 404);
  return r.file_path;
}

export function fileUrl(cfg: TgConfig, filePath: string): string {
  return `${cfg.apiBase}/file/bot${cfg.token}/${filePath}`;
}

export function extractFileId(msg: any): string | null {
  return (
    msg?.document?.file_id ||
    msg?.video?.file_id ||
    msg?.audio?.file_id ||
    msg?.voice?.file_id ||
    msg?.animation?.file_id ||
    (Array.isArray(msg?.photo) && msg.photo.length ? msg.photo[msg.photo.length - 1].file_id : null) ||
    null
  );
}

export interface UploadHandle {
  fileId: string;
  messageId: number;
  size?: number; // টেলিগ্রামের ফেরত দেওয়া ফাইল-সাইজ (ইন্টিগ্রিটি ভেরিফিকেশন)
  chatId?: number; // MTProto Vault চ্যানেলের id
}

// আসল আপলোড — multipart sendDocument, XHR upload.onprogress থেকে রিয়েল প্রগ্রেস
export async function uploadFile(
  cfg: TgConfig,
  chatId: number,
  file: { blob?: Blob; uri?: string; name: string; mime: string },
  onProgress: (sent: number, total: number) => void,
  shouldAbort: () => boolean,
): Promise<UploadHandle> {
  if (cfg.proxy) {
    const r = await mtUpload({ proxy: cfg.proxy, sessionId: cfg.sessionId }, file, onProgress, shouldAbort);
    return { fileId: r.fileId || String(r.msgId), messageId: r.msgId, size: r.size, chatId: r.chatId };
  }
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${cfg.apiBase}/bot${cfg.token}/sendDocument`);
    xhr.upload.onprogress = (e) => {
      if (shouldAbort()) {
        xhr.abort();
        return;
      }
      if (e.lengthComputable) onProgress(e.loaded, e.total);
    };
    xhr.onload = () => {
      try {
        const json = JSON.parse(xhr.responseText);
        if (json.ok === true) {
          const fileId = extractFileId(json.result);
          if (!fileId) reject(new TgError('টেলিগ্রাম ফাইল আইডি ফেরত দেয়নি', 500));
          else resolve({ fileId, messageId: json.result.message_id, size: json.result.document?.file_size ?? json.result.video?.file_size ?? json.result.audio?.file_size ?? json.result.voice?.file_size });
        } else {
          reject(new TgError(json.description || 'আপলোড ব্যর্থ', json.error_code || xhr.status));
        }
      } catch {
        reject(new TgError('টেলিগ্রামের উত্তর পড়া যায়নি', xhr.status));
      }
    };
    xhr.onerror = () => reject(new TgError('নেটওয়ার্ক সংযোগ ব্যর্থ — ইন্টারনেট চেক করুন', 0));
    xhr.onabort = () => reject(new TgError('__aborted__', 0));
    const form = new FormData();
    form.append('chat_id', String(chatId));
    form.append('disable_notification', 'true');
    if (file.blob) form.append('document', file.blob, file.name);
    else form.append('document', { uri: file.uri, name: file.name, type: file.mime } as any);
    xhr.send(form);
  });
}

// আসল ডাউনলোড — স্ট্রিম করে রিয়েল প্রগ্রেস, তারপর ডিভাইসে সেভ
export async function downloadFile(
  cfg: TgConfig,
  fileId: string,
  name: string,
  onProgress: (sent: number, total: number) => void,
  shouldAbort: () => boolean,
  policy?: string,
): Promise<{ status: string; name: string }> {
  if (cfg.proxy) return mtDownload({ proxy: cfg.proxy, sessionId: cfg.sessionId }, fileId, name, onProgress, shouldAbort, policy);
  const path = await getFilePath(cfg, fileId);
  const url = fileUrl(cfg, path);

  if (Platform.OS === 'web') {
    const res = await fetch(url);
    if (!res.ok) throw new TgError(`ডাউনলোড ব্যর্থ (HTTP ${res.status})`, res.status);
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
    } else {
      const buf = await res.arrayBuffer();
      chunks.push(new Uint8Array(buf));
      received = buf.byteLength;
      onProgress(received, received);
    }
    const blob = new Blob(chunks as BlobPart[]);
    return await saveRestoredBlob(name, blob, policy || 'overwrite');
  }

  // নেটিভ: expo-file-system দিয়ে আসল ডাউনলোড + শেয়ার শিটে সেভ
  const dest = `${FileSystem.cacheDirectory}${name}`;
  const dl = FileSystem.createDownloadResumable(url, dest, {}, (p) => {
    onProgress(p.totalBytesWritten, p.totalBytesExpectedToWrite || p.totalBytesWritten);
  });
  const result = await dl.downloadAsync();
  if (!result?.uri) throw new TgError('ডাউনলোড সম্পন্ন হয়নি', 500);
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(result.uri);
  return { status: 'written', name };
}

export function messageLink(chatId: number, msgId: number, fileChatId?: number): string {
  // Vault/চ্যানেলের entity id ঋণাত্মক (-100…) — Telegram-এর private post লিংক
  if (typeof fileChatId === 'number' && fileChatId < 0) {
    const internal = String(fileChatId).replace(/^-100/, '');
    return `https://t.me/c/${internal}/${msgId}`;
  }
  return `tg://openmessage?user_id=${chatId}&message_id=${msgId}`;
}
