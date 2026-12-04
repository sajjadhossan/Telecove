import { Platform } from 'react-native';
import { useEffect, useState } from 'react';
import { createVideoPlayer } from 'expo-video';
import type { Category } from './types';
import { getHandle, mediaUriFor } from './fileSource';

// ─── ভিডিও ফ্রেম-থাম্বনেইল ───
// ওয়েব: blob থেকে <video> + canvas দিয়ে আসল ফ্রেম ক্যাপচার (data URL)
// নেটিভ: expo-video player.generateThumbnailsAsync → native image ref

const cache = new Map<string, any>();

function captureFrame(url: string): Promise<string | undefined> {
  return new Promise((resolve) => {
    const v = document.createElement('video');
    v.muted = true;
    (v as any).playsInline = true;
    v.preload = 'auto';
    v.src = url;
    const done = (val: string | undefined) => {
      clearTimeout(to);
      v.onloadeddata = null;
      v.onseeked = null;
      v.onerror = null;
      v.removeAttribute('src');
      try {
        v.load();
      } catch {
        // ignore
      }
      resolve(val);
    };
    const to = setTimeout(() => done(undefined), 5000);
    v.onloadeddata = () => {
      try {
        v.currentTime = Math.min(1, (v.duration || 2) * 0.1);
      } catch {
        done(undefined);
      }
    };
    v.onseeked = () => {
      try {
        const c = document.createElement('canvas');
        c.width = 96;
        c.height = 96;
        const ctx = c.getContext('2d');
        if (!ctx) return done(undefined);
        const vw = v.videoWidth || 96;
        const vh = v.videoHeight || 96;
        const s = Math.max(96 / vw, 96 / vh);
        const dw = vw * s;
        const dh = vh * s;
        ctx.drawImage(v, (96 - dw) / 2, (96 - dh) / 2, dw, dh);
        done(c.toDataURL('image/jpeg', 0.7));
      } catch {
        done(undefined);
      }
    };
    v.onerror = () => done(undefined);
  });
}

export async function ensureVideoThumb(sourceId: string): Promise<any> {
  if (cache.has(sourceId)) return cache.get(sourceId);
  const h = getHandle(sourceId);
  if (!h) return undefined;
  if (Platform.OS === 'web') {
    if (!h.mime.startsWith('video/')) return undefined;
    const url = mediaUriFor(sourceId);
    if (!url) return undefined;
    const data = await captureFrame(url);
    if (data) cache.set(sourceId, data);
    return data;
  }
  try {
    const player = createVideoPlayer(h.uri!);
    const thumbs = await player.generateThumbnailsAsync([1]);
    const t = thumbs?.[0];
    if (t) cache.set(sourceId, t);
    player.release();
    return t;
  } catch {
    return undefined;
  }
}

export function useVideoThumb(sourceId: string | undefined, category: Category): any {
  const [thumb, setThumb] = useState<any>(() => (sourceId && category === 'videos' ? cache.get(sourceId) : undefined));
  useEffect(() => {
    if (!sourceId || category !== 'videos') return;
    let alive = true;
    void ensureVideoThumb(sourceId).then((t) => {
      if (alive && t) setThumb(t);
    });
    return () => {
      alive = false;
    };
  }, [sourceId, category]);
  return thumb;
}