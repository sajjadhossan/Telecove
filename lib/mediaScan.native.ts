import { Platform } from 'react-native';
import * as MediaLibrary from 'expo-media-library';
import * as FileSystem from 'expo-file-system/legacy';
import type { ScanPermission, SourceFile } from './types';
import { setHandle } from './fileSource';

// ─── নেটিভ গ্যালারি অটো-স্ক্যান (expo-media-library, অনুমতিসাপেক্ষ) ───
const mediaCache = new Map<string, { uri: string; size: number }>();

export function mediaScanSupported(): boolean {
  return Platform.OS !== 'web';
}

export async function ensureMediaPermission(): Promise<boolean> {
  const cur = await MediaLibrary.getPermissionsAsync(false);
  if (cur.granted) return true;
  const req = await MediaLibrary.requestPermissionsAsync(false);
  return req.granted;
}

export async function scanMediaLibrary(): Promise<{ files: SourceFile[]; permissions: ScanPermission[] }> {
  const perm = await MediaLibrary.getPermissionsAsync(false);
  if (!perm.granted) return { files: [], permissions: [{ label: 'গ্যালারি', granted: false }] };
  const metas = await new MediaLibrary.Query()
    .within(MediaLibrary.AssetField.MEDIA_TYPE, [MediaLibrary.MediaType.IMAGE, MediaLibrary.MediaType.VIDEO, MediaLibrary.MediaType.AUDIO])
    .orderBy({ key: MediaLibrary.AssetField.CREATION_TIME, ascending: false })
    .limit(300)
    .exeForMetadata();
  const out: SourceFile[] = [];
  for (const m of metas) {
    const id = `ml:${m.id}`;
    let rec = mediaCache.get(id);
    if (!rec) {
      try {
        const asset = new MediaLibrary.Asset(m.id);
        const uri = await asset.getUri();
        const info = await FileSystem.getInfoAsync(uri);
        rec = { uri, size: info.exists ? (info as any).size || 0 : 0 };
        mediaCache.set(id, rec);
      } catch {
        continue;
      }
    }
    setHandle(id, {
      uri: rec.uri,
      mime: m.mediaType === MediaLibrary.MediaType.IMAGE ? 'image/jpeg' : m.mediaType === MediaLibrary.MediaType.VIDEO ? 'video/mp4' : 'audio/mpeg',
    });
    out.push({
      id,
      name: m.filename || `media-${m.id}`,
      category: m.mediaType === MediaLibrary.MediaType.IMAGE ? 'photos' : m.mediaType === MediaLibrary.MediaType.VIDEO ? 'videos' : 'audio',
      size: rec.size,
      createdAt: m.creationTime || Date.now(),
      lastModified: m.modificationTime || m.creationTime || Date.now(),
      source: 'watch',
      path: rec.uri,
    });
  }
  return { files: out, permissions: [{ label: 'গ্যালারি', granted: true }] };
}
