import { Platform } from 'react-native';
import * as MediaLibrary from 'expo-media-library';
import { File } from 'expo-file-system';
import type { Category, ScanPermission, SourceFile } from './types';
import { setHandle } from './fileSource';

// ─── নেটিভ গ্যালারি অটো-স্ক্যান (expo-media-library, অনুমতিসাপেক্ষ) ───
// Android 13+ এ READ_MEDIA_IMAGES / VIDEO / AUDIO আলাদা অনুমতি — app.json-এর
// expo-media-library plugin-এ granularPermissions দিয়ে ডিক্লেয়ার করা আছে।
// সব অ্যাসেট পেজিনেট করে পড়া হয় (পুরোনো সীমা ৩০০ ছিল না), আর ফলাফল ক্যাশ করা
// হয় যাতে ১৫ সেকেন্ডের অটো-স্ক্যানে বার বার পুরো লাইব্রেরি রিজলভ না হয়।

const PAGE = 500;
// সম্পূর্ণ লাইব্রেরি পড়া হয় — কৃত্রিম সীমা নেই, শুধু অস্বাভাবিক কেসে নিরাপত্তার জন্য
const MAX_SAFETY_ASSETS = 200_000;
const MIN_INCREMENTAL_MS = 45_000; // incremental scan-এর সর্বনিম্ন বিরতি
const MIN_FULL_RESCAN_MS = 5 * 60_000; // মাঝে মাঝে পুরো লাইব্রেরি রিফ্রেশ

const GRANULAR: ('photo' | 'video' | 'audio')[] = ['photo', 'video', 'audio'];

interface CachedMedia {
  uri: string;
  size: number;
  name: string;
  mediaType: MediaLibrary.MediaType;
  createdAt: number;
  lastModified: number;
}

const cache = new Map<string, CachedMedia>();
let lastScanAt = 0;
let lastFullAt = 0;
let newestCreation = 0;
// SourceFile অ্যারে বার বার নতুন করে বানালে ১০ হাজার setHandle হয় — ক্যাশ রাখি
let sourceCache: SourceFile[] | null = null;

function categoryFor(mediaType: MediaLibrary.MediaType): Category {
  if (mediaType === MediaLibrary.MediaType.IMAGE) return 'photos';
  if (mediaType === MediaLibrary.MediaType.VIDEO) return 'videos';
  return 'audio';
}

function mimeFor(category: Category, name: string): string {
  const ext = (name.split('.').pop() || '').toLowerCase();
  if (category === 'photos') {
    if (ext === 'png') return 'image/png';
    if (ext === 'gif') return 'image/gif';
    if (ext === 'webp') return 'image/webp';
    if (ext === 'heic' || ext === 'heif') return 'image/heic';
    return 'image/jpeg';
  }
  if (category === 'videos') {
    if (ext === 'mkv') return 'video/x-matroska';
    if (ext === 'webm') return 'video/webm';
    if (ext === 'mov') return 'video/quicktime';
    return 'video/mp4';
  }
  if (ext === 'm4a' || ext === 'aac') return 'audio/aac';
  if (ext === 'wav') return 'audio/wav';
  if (ext === 'ogg' || ext === 'opus') return 'audio/ogg';
  if (ext === 'flac') return 'audio/flac';
  return 'audio/mpeg';
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  async function worker(): Promise<void> {
    for (;;) {
      const i = next++;
      if (i >= items.length) return;
      out[i] = await fn(items[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return out;
}

async function resolveMeta(meta: {
  id: string;
  filename: string | null;
  mediaType: MediaLibrary.MediaType;
  creationTime: number | null;
  modificationTime: number | null;
}): Promise<CachedMedia | null> {
  try {
    const asset = new MediaLibrary.Asset(meta.id);
    const info = await asset.getInfo();
    const uri = info.uri || (await asset.getUri());
    if (!uri) return null;
    let size = 0;
    try {
      size = new File(uri).size || 0;
    } catch {
      // কিছু content URI-তে সাইজ পড়া যায় না — ০ রাখি, আপলোডের সময় আসল সাইজ ধরা হবে
    }
    return {
      uri,
      size,
      name: info.filename || meta.filename || `media-${meta.id}`,
      mediaType: info.mediaType || meta.mediaType,
      createdAt: info.creationTime ?? meta.creationTime ?? Date.now(),
      lastModified: info.modificationTime ?? meta.modificationTime ?? info.creationTime ?? meta.creationTime ?? Date.now(),
    };
  } catch {
    return null;
  }
}

function toSource(id: string, rec: CachedMedia): SourceFile {
  const category = categoryFor(rec.mediaType);
  const sourceId = `ml:${id}`;
  const mime = mimeFor(category, rec.name);
  setHandle(sourceId, { uri: rec.uri, mime, size: rec.size });
  return {
    id: sourceId,
    name: rec.name,
    category,
    size: rec.size,
    createdAt: rec.createdAt,
    lastModified: rec.lastModified,
    source: 'watch',
    path: rec.uri,
    uri: rec.uri,
    mime,
  };
}

export function mediaScanSupported(): boolean {
  return Platform.OS !== 'web';
}

export async function ensureMediaPermission(): Promise<boolean> {
  const cur = await MediaLibrary.getPermissionsAsync(false, GRANULAR);
  if (cur.granted) return true;
  const req = await MediaLibrary.requestPermissionsAsync(false, GRANULAR);
  return req.granted;
}

export async function mediaPermissionGranted(): Promise<boolean> {
  try {
    const cur = await MediaLibrary.getPermissionsAsync(false, GRANULAR);
    return cur.granted;
  } catch {
    return false;
  }
}

// শেষ স্ক্যানে ইনডেক্স হওয়া সব মিডিয়া (UI প্রিভিউয়ের জন্য)
export function getCachedMediaFiles(): SourceFile[] {
  if (!sourceCache) sourceCache = [...cache.entries()].map(([id, rec]) => toSource(id, rec));
  return sourceCache;
}

export async function scanMediaLibrary(onProgress?: (scanned: number, note: string) => void): Promise<{ files: SourceFile[]; permissions: ScanPermission[] }> {
  const perm = await MediaLibrary.getPermissionsAsync(false, GRANULAR);
  if (!perm.granted) {
    return {
      files: [],
      permissions: [{ label: 'গ্যালারি', granted: false, note: 'ছবি/ভিডিও/অডিও দেখতে অনুমতি দিন' }],
    };
  }

  const now = Date.now();
  if (now - lastScanAt < MIN_INCREMENTAL_MS) {
    return { files: [], permissions: [{ label: 'গ্যালারি', granted: true, note: `${cache.size}টি মিডিয়া ইনডেক্সে আছে` }] };
  }

  const files: SourceFile[] = [];
  const seen = new Set<string>();
  const full = lastFullAt === 0 || now - lastFullAt > MIN_FULL_RESCAN_MS;

  const resolveBatch = async (metas: MediaLibrary.AssetMetadata[]): Promise<void> => {
    const missing = metas.filter((m) => !cache.has(m.id));
    if (missing.length) {
      const resolved = await mapLimit(missing, 8, resolveMeta);
      for (let i = 0; i < missing.length; i += 1) {
        const rec = resolved[i];
        if (rec) cache.set(missing[i].id, rec);
      }
    }
    for (const m of metas) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      const rec = cache.get(m.id);
      if (rec) files.push(toSource(m.id, rec));
      if (m.creationTime && m.creationTime > newestCreation) newestCreation = m.creationTime;
    }
    onProgress?.(seen.size, `${seen.size}টি মিডিয়া পড়া হয়েছে…`);
  };

  try {
    if (full) {
      let offset = 0;
      for (;;) {
        const metas = await new MediaLibrary.Query()
          .within(MediaLibrary.AssetField.MEDIA_TYPE, [MediaLibrary.MediaType.IMAGE, MediaLibrary.MediaType.VIDEO, MediaLibrary.MediaType.AUDIO])
          .orderBy({ key: MediaLibrary.AssetField.CREATION_TIME, ascending: false })
          .offset(offset)
          .limit(PAGE)
          .exeForMetadata();
        await resolveBatch(metas);
        offset += metas.length;
        if (metas.length < PAGE || offset >= MAX_SAFETY_ASSETS) break;
      }
      lastFullAt = now;
    } else {
      // incremental — শুধু নতুন মিডিয়া (শেষ দেখা creationTime-এর ৫ সেকেন্ড আগে থেকে)
      const since = Math.max(0, newestCreation - 5000);
      let offset = 0;
      for (;;) {
        const metas = await new MediaLibrary.Query()
          .within(MediaLibrary.AssetField.MEDIA_TYPE, [MediaLibrary.MediaType.IMAGE, MediaLibrary.MediaType.VIDEO, MediaLibrary.MediaType.AUDIO])
          .gt(MediaLibrary.AssetField.CREATION_TIME, since)
          .orderBy({ key: MediaLibrary.AssetField.CREATION_TIME, ascending: false })
          .offset(offset)
          .limit(PAGE)
          .exeForMetadata();
        await resolveBatch(metas);
        offset += metas.length;
        if (metas.length < PAGE) break;
      }
    }
    lastScanAt = now;
    sourceCache = null;
    const truncated = cache.size >= MAX_SAFETY_ASSETS;
    return {
      files,
      permissions: [
        {
          label: 'গ্যালারি',
          granted: true,
          note: `${cache.size}টি মিডিয়া ইনডেক্সে${truncated ? ' (নিরাপত্তা সীমা)' : ''}`,
        },
      ],
    };
  } catch (e: any) {
    sourceCache = null;
    return {
      files,
      permissions: [{ label: 'গ্যালারি', granted: true, note: `স্ক্যান আংশিক ব্যর্থ: ${e?.message || 'অজানা ত্রুটি'}` }],
    };
  }
}
