import type { Category, Schedule } from './types';

let seq = 0;
export function uid(): string {
  seq += 1;
  return Date.now().toString(36) + '-' + seq.toString(36) + '-' + Math.random().toString(36).slice(2, 7);
}

export function formatBytes(n: number): string {
  if (!n || n <= 0) return '0 B';
  if (n < 1024) return `${Math.round(n)} B`;
  const kb = n / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(gb < 10 ? 2 : 1)} GB`;
}

const BN_MONTHS = ['জানু', 'ফেব্রু', 'মার্চ', 'এপ্রি', 'মে', 'জুন', 'জুলা', 'আগ', 'সেপ্ট', 'অক্টো', 'নভে', 'ডিসে'];

export function formatTime(ts: number): string {
  const d = new Date(ts);
  const h = d.getHours().toString().padStart(2, '0');
  const m = d.getMinutes().toString().padStart(2, '0');
  return `${h}:${m}`;
}

export function formatDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getDate()} ${BN_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatDateTime(ts: number): string {
  return `${formatDate(ts)}, ${formatTime(ts)}`;
}

export function dayLabel(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((startOf(now) - startOf(d)) / 86400000);
  if (diff === 0) return 'আজ';
  if (diff === 1) return 'গতকাল';
  return formatDate(ts);
}

export function timeAgo(ts: number): string {
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (s < 45) return 'এইমাত্র';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} মিনিট আগে`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} ঘণ্টা আগে`;
  const d = Math.floor(h / 24);
  if (d === 1) return 'গতকাল';
  if (d < 7) return `${d} দিন আগে`;
  return formatDate(ts);
}

export interface CategoryMeta {
  label: string;
  icon: string;
  color: string;
  grad: [string, string];
}

export const CATEGORIES: Record<Category, CategoryMeta> = {
  photos: { label: 'ছবি', icon: 'images', color: '#3390EC', grad: ['#2AABEE', '#1E7FCB'] },
  videos: { label: 'ভিডিও', icon: 'videocam', color: '#9C6ADE', grad: ['#A667E0', '#7C4DCC'] },
  audio: { label: 'অডিও', icon: 'musical-notes', color: '#E0568C', grad: ['#EC6AA0', '#C93A72'] },
  documents: { label: 'ডকুমেন্ট', icon: 'document-text', color: '#F5A623', grad: ['#F7B733', '#E08E0B'] },
  apps: { label: 'অ্যাপ (APK)', icon: 'apps', color: '#31B545', grad: ['#43C65A', '#22963A'] },
  contacts: { label: 'কন্টাক্ট', icon: 'people', color: '#26A69A', grad: ['#2BBBAD', '#188A80'] },
  other: { label: 'অন্যান্য', icon: 'ellipsis-horizontal', color: '#78909C', grad: ['#90A4AE', '#607D8B'] },
};

export const CATEGORY_ORDER: Category[] = ['photos', 'videos', 'audio', 'documents', 'apps', 'contacts', 'other'];

// ─── ঘড়ি-ভিত্তিক দৈনিক শিডিউল (লোকাল সময় রাত ২:০০) ───
export function dailyTarget(now: number): number {
  const d = new Date(now);
  d.setHours(2, 0, 0, 0);
  return d.getTime();
}

export function nextDailyRun(now: number): number {
  const t = dailyTarget(now);
  return now < t ? t : t + 86400000;
}

// আজকের রাত ২:০০ পার হয়েছে এবং সেই রান এখনো হয়নি → ক্যাচ-আপ প্রাপ্য
export function dailyDue(last: number | null, now: number): boolean {
  const t = dailyTarget(now);
  return now >= t && (last == null || last < t);
}

export function dailyLabel(now: number): string {
  const t = dailyTarget(now);
  const target = now < t ? t : t + 86400000;
  const day = new Date(target).getDate() === new Date(now).getDate() ? 'আজ' : 'আগামীকাল';
  return `${day} রাত ২:০০`;
}

export function formatEta(s: number | null): string {
  if (s == null || !isFinite(s)) return '—';
  const t = Math.max(0, Math.round(s));
  if (t < 60) return `${t} সেকেন্ড`;
  if (t < 3600) return `${Math.floor(t / 60)} মিনিট`;
  return `${Math.floor(t / 3600)} ঘণ্টা ${Math.floor((t % 3600) / 60)} মি`;
}

export function formatCountdown(s: number): string {
  if (s >= 3600) {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return `${h} ঘণ্টা ${m} মিনিট`;
  }
  if (s >= 60) return `${Math.floor(s / 60)} মিনিট`;
  return `${s} সেকেন্ড`;
}

export const SCHEDULES: Record<Schedule, { label: string; short: string; seconds: number }> = {
  instant: { label: 'তাত্ক্ষণিক (নতুন ফাইল পেলেই)', short: 'তাত্ক্ষণিক', seconds: 15 },
  '15m': { label: 'প্রতি ১৫ মিনিট', short: '১৫ মিনিট', seconds: 900 },
  '1h': { label: 'প্রতি ঘণ্টা', short: '১ ঘণ্টা', seconds: 3600 },
  daily: { label: 'প্রতিদিন (রাত ২টা)', short: 'দৈনিক', seconds: 86400 },
};
