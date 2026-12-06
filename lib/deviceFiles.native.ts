import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File } from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import { Platform } from 'react-native';
import type { Category, ScanPermission, SourceFile } from './types';
import { categoryFromName, setHandle } from './fileSource';

// ─── পুরো ডিভাইস স্টোরেজ স্ক্যান ───
// দুইটি পথ সমর্থিত:
// ১) SAF (Directory.pickDirectoryAsync) — ইউজারের বাছাই করা যেকোনো ফোল্ডার,
//    অনুমতি ফোন রিস্টার্টের পরেও থাকে (takePersistableUriPermission)।
// ২) All-files access (MANAGE_EXTERNAL_STORAGE) — পুরো internal storage,
//    হাইড/ডট-ফাইল, Downloads, Documents, WhatsApp ইত্যাদি সব ফোল্ডার।
// কোনো ফোল্ডার বাদ দেওয়া হয় না; inaccessible হলে তালিকায় দেখানো হয়।

const ROOT_KEY = 'telecove.deviceRootUri';
const NAME_KEY = 'telecove.deviceRootName';
const INTERNAL_ROOT = 'file:///storage/emulated/0';
const ANDROID_PACKAGE = 'com.telecove.app';

const DEFAULT_MAX_FILES = 60000;
const DEFAULT_MAX_DEPTH = 32;
const SKIP_DIRS = new Set(['lost+found']);
const PRIORITY_DIRS = [
  'dcim', 'pictures', 'movies', 'download', 'downloads', 'documents', 'music',
  'whatsapp', 'telegram', 'recordings', 'videos', 'audio', 'bluetooth', 'screenshots',
];

export interface DeviceFolder {
  name: string;
  path: string;
  count: number;
  size: number;
  hidden: number;
}

export interface DeviceScanResult {
  rootName: string;
  rootUri: string;
  source: 'full' | 'saf';
  files: SourceFile[];
  folders: DeviceFolder[];
  hiddenCount: number;
  inaccessible: { path: string; reason: string }[];
  permissions: ScanPermission[];
  truncated: boolean;
  at: number;
}

let lastScan: DeviceScanResult | null = null;

export function deviceScanSupported(): boolean {
  return Platform.OS === 'android';
}

export async function getDeviceRootInfo(): Promise<{ uri: string; name: string } | null> {
  try {
    const map = await AsyncStorage.getMany([ROOT_KEY, NAME_KEY]);
    if (!map[ROOT_KEY]) return null;
    return { uri: map[ROOT_KEY]!, name: map[NAME_KEY] || 'ডিভাইস স্টোরেজ' };
  } catch {
    return null;
  }
}

export async function pickDeviceRoot(): Promise<{ ok: boolean; uri?: string; name?: string; error?: string }> {
  if (!deviceScanSupported()) return { ok: false, error: 'শুধু Android-এ সাপোর্টেড' };
  try {
    const dir = await Directory.pickDirectoryAsync(INTERNAL_ROOT);
    const name = dir.name || 'ডিভাইস স্টোরেজ';
    await AsyncStorage.setMany({
      [ROOT_KEY]: dir.uri,
      [NAME_KEY]: name,
    });
    return { ok: true, uri: dir.uri, name };
  } catch (e: any) {
    const msg = String(e?.message || '');
    if (/cancel/i.test(msg)) return { ok: false };
    return { ok: false, error: msg || 'ফোল্ডার অ্যাক্সেস দেওয়া যায়নি' };
  }
}

export async function forgetDeviceRoot(): Promise<void> {
  lastScan = null;
  await AsyncStorage.removeMany([ROOT_KEY, NAME_KEY]).catch(() => {});
}

// ─── All-files access (MANAGE_EXTERNAL_STORAGE) ───
// সেটিংসে গিয়ে ব্যবহারকারী একবার টগল করবেন; Android নিজেই এটা সংরক্ষণ করে।
// Android-এ "আছে কি না" সরাসরি জিজ্ঞাসার API নেই — তাই রুটে একটি লুকানো
// প্রোব ফাইল লিখে দেখি (শুধু all-files access থাকলে লেখা যায়), সাথে সাথে মুছে ফেলি।
let accessCache: { value: boolean; at: number } | null = null;

export async function hasAllFilesAccess(): Promise<boolean> {
  if (!deviceScanSupported()) return false;
  // শুধু ইতিবাচক ফলাফল ক্যাশ করি — সেটিংস থেকে ফিরে এলে সাথে সাথে নতুন করে দেখবে
  if (accessCache?.value && Date.now() - accessCache.at < 60_000) return true;
  let granted = false;
  try {
    const probe = new File(`${INTERNAL_ROOT}/.telecove_access_probe`);
    probe.create({ overwrite: true, intermediates: false });
    try {
      probe.delete();
    } catch {
      // প্রোব মুছতে না পারলেও অ্যাক্সেস আছে
    }
    granted = true;
  } catch {
    // লেখা যায়নি — নিচে পড়ার চেষ্টা
  }
  if (!granted) {
    try {
      const entries = new Directory(INTERNAL_ROOT).list();
      if (entries.length > 0) {
        const known = new Set([
          'DCIM', 'Download', 'Downloads', 'Documents', 'Pictures', 'Movies', 'Music', 'Android',
          'WhatsApp', 'Telegram', 'MIUI', 'bluetooth', 'Alarms', 'Notifications', 'Podcasts',
          'Ringtones', 'Recordings', 'Audio', 'Videos', '.thumbnails', 'Samsung', 'Pictures',
        ]);
        granted = entries.some((e) => known.has(e.name));
      }
    } catch {
      granted = false;
    }
  }
  accessCache = { value: granted, at: Date.now() };
  return granted;
}

export function invalidateDeviceAccessCache(): void {
  accessCache = null;
}

export async function openAllFilesAccessSettings(): Promise<boolean> {
  if (!deviceScanSupported()) return false;
  accessCache = null;
  try {
    await IntentLauncher.startActivityAsync('android.settings.MANAGE_APP_ALL_FILES_ACCESS_PERMISSION', { data: `package:${ANDROID_PACKAGE}` });
    return true;
  } catch {
    try {
      await IntentLauncher.startActivityAsync('android.settings.MANAGE_ALL_FILES_ACCESS_PERMISSION');
      return true;
    } catch {
      return false;
    }
  }
}

export function getLastDeviceScan(): DeviceScanResult | null {
  return lastScan;
}

function hashUri(uri: string): string {
  let h = 2166136261;
  for (let i = 0; i < uri.length; i += 1) {
    h ^= uri.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

async function resolveRoot(mode: 'auto' | 'full' | 'saf'): Promise<{ uri: string; name: string; source: 'full' | 'saf' } | null> {
  if (mode !== 'saf') {
    if (mode === 'full') {
      if (await hasAllFilesAccess()) return { uri: INTERNAL_ROOT, name: 'Internal storage', source: 'full' };
      return null;
    }
    // auto: বাছাই করা SAF ফোল্ডার থাকলে সেটাই আগে (নির্ভরযোগ্য), নাহলে all-files
    const safFirst = await getDeviceRootInfo();
    if (safFirst) return { uri: safFirst.uri, name: safFirst.name, source: 'saf' };
    if (await hasAllFilesAccess()) return { uri: INTERNAL_ROOT, name: 'Internal storage', source: 'full' };
    return null;
  }
  const saf = await getDeviceRootInfo();
  if (!saf) return null;
  return { uri: saf.uri, name: saf.name, source: 'saf' };
}

export async function scanDeviceRoot(opts: { maxFiles?: number; maxDepth?: number; mode?: 'auto' | 'full' | 'saf' } = {}): Promise<DeviceScanResult> {
  const empty = (note: string, granted = false): DeviceScanResult => ({
    rootName: '',
    rootUri: '',
    source: 'saf',
    files: [],
    folders: [],
    hiddenCount: 0,
    inaccessible: [],
    permissions: [{ label: 'ডিভাইস স্টোরেজ', granted, note }],
    truncated: false,
    at: Date.now(),
  });

  if (!deviceScanSupported()) return empty('ওয়েবে পুরো স্টোরেজ স্ক্যান নেই — ফাইল পিকার/ফোল্ডার ওয়াচ ব্যবহার করুন');
  const rootInfo = await resolveRoot(opts.mode ?? 'auto');
  if (!rootInfo) return empty('স্টোরেজ অ্যাক্সেস নেই — "সব ফাইল অ্যাক্সেস" দিন বা একটি ফোল্ডার বাছাই করুন');

  const maxFiles = opts.maxFiles ?? DEFAULT_MAX_FILES;
  const maxDepth = opts.maxDepth ?? DEFAULT_MAX_DEPTH;
  const files: SourceFile[] = [];
  const inaccessible: DeviceScanResult['inaccessible'] = [];
  const folderMap = new Map<string, { name: string; count: number; size: number; hidden: number }>();
  let hiddenCount = 0;
  let truncated = false;

  const ensureFolder = (rel: string) => {
    const key = rel || '(root)';
    let agg = folderMap.get(key);
    if (!agg) {
      agg = { name: key, count: 0, size: 0, hidden: 0 };
      folderMap.set(key, agg);
    }
    return agg;
  };

  let root: Directory;
  try {
    root = new Directory(rootInfo.uri);
  } catch (e: any) {
    return empty(`স্টোরেজ রুট খোলা যায়নি: ${e?.message || 'অজানা ত্রুটি'}`);
  }
  const rootKey = `${rootInfo.source}-${hashUri(rootInfo.uri)}`;

  const walk = async (dir: Directory, rel: string, depth: number): Promise<void> => {
    if (files.length >= maxFiles) {
      truncated = true;
      return;
    }
    ensureFolder(rel);
    let entries: (File | Directory)[];
    try {
      entries = dir.list();
    } catch (e: any) {
      inaccessible.push({ path: rel || rootInfo.name, reason: e?.message || 'প্রবেশ করা যায়নি' });
      return;
    }
    entries.sort((a, b) => {
      const ad = a instanceof Directory ? 0 : 1;
      const bd = b instanceof Directory ? 0 : 1;
      if (ad !== bd) return ad - bd;
      // মিডিয়া-ফোল্ডার আগে (বড় স্ক্যানে সীমায় পৌঁছালেও ছবি/ভিডিও আগে পাওয়া যায়),
      // Android/data-এর মতো ভারী ফোল্ডার ও ডট-ফোল্ডার পরে
      const rank = (n: string) => {
        if (n.startsWith('.')) return 30;
        const i = PRIORITY_DIRS.indexOf(n.toLowerCase());
        if (i >= 0) return i;
        if (n.toLowerCase() === 'android') return 25;
        return 20;
      };
      const ra = rank(a.name);
      const rb = rank(b.name);
      if (ra !== rb) return ra - rb;
      return a.name.localeCompare(b.name);
    });

    for (const entry of entries) {
      if (files.length >= maxFiles) {
        truncated = true;
        return;
      }
      const name = entry.name || '';
      if (!name) continue;
      const childRel = rel ? `${rel}/${name}` : name;
      if (entry instanceof Directory) {
        if (SKIP_DIRS.has(name.toLowerCase()) || depth >= maxDepth) {
          ensureFolder(childRel); // বাদ দেওয়া ফোল্ডারও তালিকায় দেখাবে
          continue;
        }
        await walk(entry, childRel, depth + 1);
        continue;
      }

      let size = 0;
      try {
        size = entry.size || 0;
      } catch {
        size = 0;
      }
      let mime = '';
      try {
        mime = entry.type || '';
      } catch {
        mime = '';
      }
      let createdAt = Date.now();
      try {
        createdAt = entry.creationTime || Date.now();
      } catch {
        createdAt = Date.now();
      }
      let modifiedAt = createdAt;
      try {
        modifiedAt = entry.lastModified || createdAt;
      } catch {
        modifiedAt = createdAt;
      }

      const isHidden = name.startsWith('.') || childRel.split('/').some((seg) => seg.startsWith('.'));
      const category: Category = categoryFromName(name, mime);
      const id = `d:${rootKey}:${childRel}`;
      try {
        setHandle(id, { uri: entry.uri, mime: mime || 'application/octet-stream', size });
      } catch {
        // handle সেট করা না গেলেও ফাইল তালিকায় থাকবে; আপলোডের সময় URI লাগবে
      }
      files.push({
        id,
        name,
        category,
        size,
        createdAt,
        lastModified: modifiedAt,
        source: 'watch',
        path: childRel,
        uri: entry.uri,
        mime: mime || 'application/octet-stream',
      });
      if (isHidden) hiddenCount += 1;

      const parentAgg = ensureFolder(rel);
      parentAgg.count += 1;
      parentAgg.size += size;
      if (isHidden) parentAgg.hidden += 1;

      if (files.length % 120 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
    }
  };

  try {
    await walk(root, '', 0);
  } catch (e: any) {
    inaccessible.push({ path: rootInfo.name, reason: e?.message || 'স্ক্যান ব্যর্থ' });
  }

  const folders = [...folderMap.entries()]
    .map(([, v]) => ({ name: v.name, path: v.name === '(root)' ? '' : v.name, count: v.count, size: v.size, hidden: v.hidden }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  const result: DeviceScanResult = {
    rootName: rootInfo.name,
    rootUri: rootInfo.uri,
    source: rootInfo.source,
    files,
    folders,
    hiddenCount,
    inaccessible,
    permissions: [
      {
        label: 'ডিভাইস স্টোরেজ',
        granted: files.length > 0,
        note: files.length
          ? `${files.length}টি ফাইল, ${folders.length}টি ফোল্ডার, ${hiddenCount}টি হাইড ফাইল${truncated ? ' (সর্বোচ্চ সীমায় থেমেছে)' : ''}`
          : rootInfo.source === 'full'
            ? 'কোনো ফাইল পাওয়া যায়নি'
            : 'কোনো ফাইল পাওয়া যায়নি — রুট ফোল্ডার আবার বেছে নিন',
      },
    ],
    truncated,
    at: Date.now(),
  };
  lastScan = result;
  return result;
}
