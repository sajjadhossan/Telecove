// ─── টেলিকোভ: কেন্দ্রীয় টাইপ ডেফিনিশন (রিয়েল Bot API ইঞ্জিন) ───

export type Category =
  | 'photos'
  | 'videos'
  | 'audio'
  | 'documents'
  | 'apps'
  | 'contacts'
  | 'other';

export type Schedule = 'instant' | '15m' | '1h' | 'daily';
export type ThemeMode = 'system' | 'light' | 'dark';
export type QueueStatus = 'queued' | 'uploading' | 'waiting' | 'paused' | 'done' | 'error';
export type Direction = 'backup' | 'restore';
export type ActivityType = 'backup' | 'restore' | 'delete' | 'system' | 'scan' | 'error';

// ডিভাইসের আসল ফাইল — ইউজারের বাছাই করা ফাইল বা ওয়াচ-করা ফোল্ডার থেকে
export interface SourceFile {
  id: string;
  name: string;
  category: Category;
  size: number; // bytes
  createdAt: number;
  lastModified: number;
  source: 'pick' | 'watch';
  path?: string;
}

// টেলিগ্রাম ক্লাউডে আসল আপলোড হওয়া ফাইল (মেসেজ আইডি + file_id সহ)
export interface CloudFile {
  id: string;
  sourceId: string;
  name: string;
  category: Category;
  size: number;
  uploadedAt: number;
  msgId: number;
  fileId: string;
  restoredAt?: number;
}

export interface QueueItem {
  id: string;
  sourceId: string;
  name: string;
  category: Category;
  size: number;
  progress: number; // 0-100 — আসল আপলোড/ডাউনলোড বাইট থেকে
  speed: number; // MB/s — আসল পরিমাপ
  status: QueueStatus;
  mode: 'auto' | 'manual';
  direction: Direction;
  fileId?: string; // রিস্টোরের জন্য
  waitReason?: string;
  error?: string;
  finishedAt?: number;
  retries?: number; // অটো-রিট্রই চেষ্টার সংখ্যা
  retryAt?: number; // পরবর্তী অটো-রিট্রইয়ের সময় (ব্যাকঅফ)
  autoPaused?: boolean; // অফলাইনে অটো-পজ — অনলাইনে ফিরলে অটো-রিজিউম
  skipped?: boolean; // একই নামের ফাইল থাকায় রিস্টোর বাদ
  conflict?: boolean; // একই নামের ফাইল — ইউজারের সিদ্ধান্তের অপেক্ষায়
  conflictChoice?: 'overwrite' | 'rename' | 'skip';
}

export interface ActivityEntry {
  id: string;
  type: ActivityType;
  title: string;
  subtitle?: string;
  size?: number;
  at: number;
  category?: Category;
}

export interface Settings {
  autoBackup: boolean;
  categories: Record<Category, boolean>;
  wifiOnly: boolean;
  chargingOnly: boolean;
  schedule: Schedule;
  theme: ThemeMode;
  notifications: boolean;
  apiBase: string; // api.telegram.org অথবা নিজের Local Bot API Server
  mediaScan: boolean; // নেটিভ গ্যালারি অটো-স্ক্যান
  ignore: string[]; // ব্যাকআপ বাদ-দেওয়ার প্যাটার্ন (.ext / ফোল্ডার / পাথ-অংশ)
  restoreDest: 'default' | 'folder';
  restoreConflict: 'ask' | 'overwrite' | 'rename' | 'skip';
}

export interface Session {
  mode?: 'bot' | 'mtproto';
  proxyUrl?: string;
  sessionId?: string;
  name: string;
  username: string;
  userId: number;
  chatId: number;
  botUsername: string;
  botToken: string;
  apiBase: string;
  color: string;
  connectedAt: number;
}

export interface EnvInfo {
  network: 'wifi' | 'cellular' | 'other' | 'unknown';
  charging: boolean | null;
  online: boolean;
}

export interface Toast {
  id: string;
  text: string;
  kind: 'success' | 'info' | 'error';
  ttl: number;
}

export interface ScanIssue {
  path: string;
  reason: string;
}

export interface ScanPermission {
  label: string;
  granted: boolean;
  note?: string;
}

export interface ScanReport {
  inaccessible: ScanIssue[];
  permissions: ScanPermission[];
  at: number | null;
}

export interface AppState {
  hydrated: boolean;
  session: Session | null;
  settings: Settings;
  sources: SourceFile[];
  cloud: CloudFile[];
  queue: QueueItem[];
  activity: ActivityEntry[];
  deletedIds: string[];
  scanIn: number;
  toast: Toast | null;
  env: EnvInfo;
  watchName: string | null;
  watchPending: string | null;
  deletePending: string[];
  lastDailyRun: number | null;
  scan: ScanReport;
  ignored: { count: number; bytes: number };
}

export type Action =
  | { type: 'HYDRATE'; saved: Partial<AppState> }
  | { type: 'LOGIN'; session: Session }
  | { type: 'LOGOUT' }
  | { type: 'TICK'; dt: number }
  | { type: 'SCAN_RESET' }
  | { type: 'UPDATE_SETTINGS'; patch: Partial<Settings> }
  | { type: 'TOGGLE_CATEGORY'; cat: Category }
  | { type: 'TOGGLE_AUTO' }
  | { type: 'START_BACKUP'; categories?: Category[] }
  | { type: 'REGISTER_FILES'; files: SourceFile[]; mode: 'auto' | 'manual' }
  | { type: 'WATCH_SET'; name: string | null }
  | { type: 'WATCH_PENDING'; name: string | null }
  | { type: 'ITEM_START'; id: string }
  | { type: 'ITEM_WAIT'; id: string; reason: string }
  | { type: 'ITEM_PROGRESS'; id: string; progress: number; speed: number }
  | { type: 'ITEM_DONE'; id: string; msgId?: number; fileId?: string }
  | { type: 'ITEM_ERROR'; id: string; error: string }
  | { type: 'PAUSE_ITEM'; id: string }
  | { type: 'RESUME_ITEM'; id: string }
  | { type: 'CANCEL_ITEM'; id: string }
  | { type: 'PAUSE_ALL' }
  | { type: 'RESUME_ALL' }
  | { type: 'CLEAR_DONE' }
  | { type: 'RESTORE_FILES'; cloudIds: string[] }
  | { type: 'DELETE_FILES'; cloudIds: string[] }
  | { type: 'DELETE_DONE'; ids: string[]; error?: string }
  | { type: 'CLEAR_ACTIVITY' }
  | { type: 'IMPORT_LOG'; entries: ActivityEntry[] }
  | { type: 'SCAN_REPORT'; report: ScanReport }
  | { type: 'RETRY_FAILED' }
  | { type: 'ITEM_SKIPPED'; id: string }
  | { type: 'ITEM_CONFLICT'; id: string }
  | { type: 'RESOLVE_CONFLICT'; id: string; choice: 'overwrite' | 'rename' | 'skip' }
  | { type: 'EDIT_PROFILE'; name: string }
  | { type: 'RESET_INDEX' }
  | { type: 'IMPORT_INDEX'; payload: { cloud: CloudFile[]; sources: SourceFile[]; deletedIds: string[] } }
  | { type: 'REFRESH_INDEX'; files: CloudFile[] }
  | { type: 'ENV'; env: EnvInfo }
  | { type: 'DAILY_DONE'; at: number }
  | { type: 'BATCH_SUMMARY'; ok: number; fail: number; bytes: number }
  | { type: 'TOAST'; text: string; kind?: Toast['kind']; ttl?: number }
  | { type: 'DISMISS_TOAST' };
