import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as Network from 'expo-network';
import * as Battery from 'expo-battery';
import type { Category, EnvInfo, SourceFile } from './types';
import { uid } from './format';

// ─── আসল ডিভাইস ফাইল সোর্স ───
// ১) ফাইল পিকার: ইউজারের বাছাই করা আসল ফাইল (ওয়েবে File, নেটিভে uri)
// ২) ফোল্ডার ওয়াচ: File System Access API দিয়ে আসল ফোল্ডার স্ক্যান (Chrome/Edge),
//    হ্যান্ডেল IndexedDB-তে সেভ → রিলোডের পরেও অটো-ব্যাকআপ চালু থাকে

export interface FileHandle {
  blob?: Blob;
  uri?: string;
  mime: string;
  size?: number;
}

const handles = new Map<string, FileHandle>();
export function setHandle(id: string, h: FileHandle) {
  handles.set(id, h);
}
export function getHandle(id: string): FileHandle | undefined {
  return handles.get(id);
}

const EXT_MAP: [RegExp, Category][] = [
  [/\.(jpe?g|png|gif|webp|bmp|heic|heif|avif|svg|dng|raw|tiff?|jfif)$/i, 'photos'],
  [/\.(mp4|mkv|mov|avi|webm|3gp|3g2|m4v|ts|mts|m2ts|flv|wmv|mpg|mpeg|ogv)$/i, 'videos'],
  [/\.(mp3|m4a|aac|wav|ogg|opus|flac|amr|wma|aiff?|mid|midi)$/i, 'audio'],
  [/\.(apk|aab|xapk|apks|ipa)$/i, 'apps'],
  [/\.(vcf|vcard)$/i, 'contacts'],
  [/\.(pdf|docx?|xlsx?|pptx?|txt|md|epub|mobi|csv|rtf|odt|ods|odp|zip|7z|rar|tar|gz)$/i, 'documents'],
];

export function categoryFromName(name: string, mime?: string): Category {
  for (const [re, cat] of EXT_MAP) if (re.test(name)) return cat;
  if (mime) {
    if (mime.startsWith('image/')) return 'photos';
    if (mime.startsWith('video/')) return 'videos';
    if (mime.startsWith('audio/')) return 'audio';
    if (mime === 'text/vcard') return 'contacts';
    if (mime.startsWith('text/') || mime.includes('pdf') || mime.includes('document') || mime.includes('zip')) return 'documents';
  }
  return 'other';
}

export async function pickFiles(): Promise<SourceFile[]> {
  const res = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: false, type: '*/*' });
  if (res.canceled || !res.assets?.length) return [];
  const out: SourceFile[] = [];
  for (const a of res.assets) {
    const id = uid();
    const size = a.size || 0;
    const mime = a.mimeType || 'application/octet-stream';
    const anyA = a as any;
    if (Platform.OS === 'web' && anyA.file) setHandle(id, { blob: anyA.file as Blob, mime });
    else setHandle(id, { uri: a.uri, mime });
    out.push({
      id,
      name: a.name,
      category: categoryFromName(a.name, mime),
      size,
      createdAt: Date.now(),
      lastModified: a.lastModified || Date.now(),
      source: 'pick',
      uri: Platform.OS === 'web' ? undefined : a.uri,
      mime,
    });
  }
  return out;
}

// ─── ফোল্ডার ওয়াচ (ওয়ে, File System Access API) ───
const IDB_NAME = 'teledrive-watch';
const IDB_STORE = 'handles';

function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(key: string, val: any): Promise<void> {
  const db = await idb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(val, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

async function idbGet(key: string): Promise<any> {
  const db = await idb();
  const val = await new Promise<any>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const rq = tx.objectStore(IDB_STORE).get(key);
    rq.onsuccess = () => resolve(rq.result);
    rq.onerror = () => reject(rq.error);
  });
  db.close();
  return val;
}

async function idbDel(key: string): Promise<void> {
  const db = await idb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export function watchSupported(): boolean {
  return Platform.OS === 'web' && typeof (window as any).showDirectoryPicker === 'function';
}

let watchHandle: any = null;

export async function startWatch(): Promise<string | null> {
  if (!watchSupported()) return null;
  const handle = await (window as any).showDirectoryPicker({ mode: 'read' });
  watchHandle = handle;
  await idbSet('dir', handle);
  return handle.name as string;
}

let pendingName: string | null = null;

// রিলোডের পর অনুমতি না মিললে ওয়াচ চুপচাপ হারায় না — নামটা মনে রাখা হয়
export function watchPendingName(): string | null {
  return pendingName;
}

export async function loadWatch(): Promise<string | null> {
  if (!watchSupported()) return null;
  try {
    const handle = await idbGet('dir');
    if (!handle) return null;
    const perm = await handle.queryPermission({ mode: 'read' });
    if (perm !== 'granted') {
      // requestPermission-এর জন্য user-gesture দরকার — নবায়ন বাটন থেকে হবে
      pendingName = handle.name as string;
      return null;
    }
    watchHandle = handle;
    pendingName = null;
    return handle.name as string;
  } catch {
    return null;
  }
}

// ইউজার-জেসচার (বাটন) থেকে অনুমতি নবায়ন
export async function renewWatch(): Promise<{ ok: boolean; name?: string; missing?: boolean }> {
  if (!watchSupported()) return { ok: false, missing: true };
  try {
    const handle = await idbGet('dir');
    if (!handle) {
      pendingName = null;
      return { ok: false, missing: true };
    }
    const perm = await handle.requestPermission({ mode: 'read' });
    if (perm !== 'granted') return { ok: false };
    watchHandle = handle;
    pendingName = null;
    return { ok: true, name: handle.name as string };
  } catch {
    return { ok: false };
  }
}

export async function stopWatch(): Promise<void> {
  watchHandle = null;
  pendingName = null;
  await idbDel('dir').catch(() => {});
}

export function hasWatch(): boolean {
  return !!watchHandle;
}

// আসল ফোল্ডার রিকার্সিভ স্ক্যান (গভীরতা ≤ ৪, সর্বোচ্চ ৮০০ ফাইল)
// প্রবেশ করা যায়নি এমন ফোল্ডারের তালিকাও ফেরত দেয়
export async function scanWatch(): Promise<{ files: SourceFile[]; inaccessible: { path: string; reason: string }[] }> {
  if (!watchHandle) return { files: [], inaccessible: [] };
  const out: SourceFile[] = [];
  const inaccessible: { path: string; reason: string }[] = [];
  async function walk(dir: any, prefix: string, depth: number): Promise<void> {
    if (depth > 4 || out.length >= 800) return;
    let iter: any;
    try {
      iter = dir.values();
    } catch (e: any) {
      inaccessible.push({ path: prefix || dir.name || '/', reason: e?.message || 'প্রবেশ করা যায়নি' });
      return;
    }
    for await (const entry of iter) {
      if (out.length >= 800) return;
      if (entry.kind === 'file') {
        const f: File = await entry.getFile();
        const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
        const id = `w:${rel}`;
        setHandle(id, { blob: f, mime: f.type || 'application/octet-stream' });
        out.push({
          id,
          name: entry.name,
          category: categoryFromName(entry.name, f.type),
          size: f.size,
          createdAt: f.lastModified,
          lastModified: f.lastModified,
          source: 'watch',
          path: rel,
        });
      } else if (entry.kind === 'directory' && !entry.name.startsWith('.')) {
        await walk(entry, prefix ? `${prefix}/${entry.name}` : entry.name, depth + 1);
      }
    }
  }
  try {
    await walk(watchHandle, '', 0);
  } catch (e: any) {
    inaccessible.push({ path: watchHandle.name || '/', reason: e?.message || 'স্ক্যান ব্যর্থ' });
  }
  return { files: out, inaccessible };
}

// ─── আসল নেটওয়ার্ক / ব্যাটারি সেন্সর ───
export async function readEnv(): Promise<EnvInfo> {
  let network: EnvInfo['network'] = 'unknown';
  let charging: boolean | null = null;
  let online = true;
  try {
    if (Platform.OS === 'web') {
      online = navigator.onLine !== false;
      const conn = (navigator as any).connection;
      if (conn?.type) network = conn.type === 'wifi' ? 'wifi' : conn.type === 'cellular' ? 'cellular' : 'other';
      else if (conn?.effectiveType) network = 'other';
      if ((navigator as any).getBattery) {
        const b = await (navigator as any).getBattery();
        charging = !!b.charging;
      }
    } else {
      const st = await Network.getNetworkStateAsync();
      online = !!st.isConnected;
      network = st.type === Network.NetworkStateType.WIFI ? 'wifi' : st.type === Network.NetworkStateType.CELLULAR ? 'cellular' : st.isConnected ? 'other' : 'unknown';
      const bs = await Battery.getBatteryStateAsync();
      charging = bs === Battery.BatteryState.CHARGING || bs === Battery.BatteryState.FULL;
    }
  } catch {
    // সেন্সর না থাকলে unknown — শর্তগুলো তথ্যের অভাবে আটকাবে না
  }
  return { network, charging, online };
}

// অনলাইন/অফলাইন ইভেন্টে সাথে সাথে সাড়া (১৫s পোলিংয়ের অপেক্ষা নয়)
export function watchEnv(cb: () => void): () => void {
  if (Platform.OS === 'web') {
    const on = () => cb();
    window.addEventListener('online', on);
    window.addEventListener('offline', on);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', on);
    };
  }
  const sub = Network.addNetworkStateListener(() => cb());
  return () => sub.remove();
}

// ─── আসল ছবি প্রিভিউ: সোর্স blob থেকে object URL (একবারই তৈরি হয়) ───
const previewCache = new Map<string, string>();

export function previewUriFor(sourceId: string): string | undefined {
  if (Platform.OS !== 'web' || typeof URL.createObjectURL !== 'function') return undefined;
  const cached = previewCache.get(sourceId);
  if (cached) return cached;
  const h = handles.get(sourceId);
  if (!h?.blob || !h.mime.startsWith('image/')) return undefined;
  const url = URL.createObjectURL(h.blob);
  previewCache.set(sourceId, url);
  return url;
}

// যেকোনো মিডিয়া (ছবি/ভিডিও/অডিও) প্লেব্যাকের জন্য আসল object URL
export function mediaUriFor(sourceId: string): string | undefined {
  if (Platform.OS !== 'web' || typeof URL.createObjectURL !== 'function') return undefined;
  const cached = previewCache.get(sourceId);
  if (cached) return cached;
  const h = handles.get(sourceId);
  if (!h?.blob) return undefined;
  const url = URL.createObjectURL(h.blob);
  previewCache.set(sourceId, url);
  return url;
}
