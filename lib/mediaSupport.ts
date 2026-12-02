import { Platform } from 'react-native';

// ─── মিডিয়া ফরম্যাট সাপোর্ট ডিটেকশন ───
// ওয়েবে আসল ব্রাউজার ক্যাপাবিলিটি (canPlayType) দিয়ে যাচাই; নেটিভে প্ল্যাটফর্ম কোডেক ধরে নেওয়া হয়

const VIDEO_MIME: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/x-m4v',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
  '3gp': 'video/3gpp',
  ts: 'video/mp2t',
};

const AUDIO_MIME: Record<string, string> = {
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  opus: 'audio/ogg; codecs=opus',
  flac: 'audio/flac',
  amr: 'audio/amr',
};

export function extOf(name: string): string {
  const i = name.lastIndexOf('.');
  return i >= 0 ? name.slice(i + 1).toLowerCase() : '';
}

export interface MediaSupport {
  supported: boolean;
  reason?: string;
}

export function mediaSupport(kind: 'photos' | 'videos' | 'audio', name: string): MediaSupport {
  const ext = extOf(name);
  if (Platform.OS !== 'web') return { supported: true };
  if (kind === 'photos') {
    if (['heic', 'heif', 'tif', 'tiff'].includes(ext)) {
      return { supported: false, reason: `ব্রাউজার .${ext} ইমেজ ফরম্যাট ডিকোড করতে পারে না — নেটিভ ভিউয়ার বা রিস্টোর প্রয়োজন।` };
    }
    return { supported: true };
  }
  const mime = kind === 'videos' ? VIDEO_MIME[ext] : AUDIO_MIME[ext];
  if (!mime) {
    return { supported: false, reason: `.${ext || 'অজানা'} ফরম্যাটের MIME টাইপ জানা নেই — এই প্ল্যাটফর্মে প্লেব্যাক অনিশ্চিত।` };
  }
  const el = document.createElement(kind === 'videos' ? 'video' : 'audio');
  const can = el.canPlayType(mime);
  if (can === '') {
    return { supported: false, reason: `ব্রাউজারের ${kind === 'videos' ? 'ভিডিও' : 'অডিও'} প্লেয়ার .${ext} (${mime}) সমর্থন করে না।` };
  }
  return { supported: true };
}