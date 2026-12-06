import React, { createContext, useContext, useEffect, useMemo, useReducer, useRef } from 'react';
import { AppState as RNAppState, Platform, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Action, ActivityEntry, AppState, Category, CloudFile, EnvInfo, QueueItem, Session, Settings, SourceFile } from '../lib/types';
import { uid, SCHEDULES, dailyDue, nextDailyRun, formatBytes } from '../lib/format';
import { getHandle, pickFiles, readEnv, watchEnv, scanWatch, startWatch, stopWatch, hasWatch, loadWatch, categoryFromName, watchPendingName, renewWatch } from '../lib/fileSource';
import { mediaScanSupported, scanMediaLibrary } from '../lib/mediaScan';
import { mtList } from '../lib/mtproto';
import { directUpload, directDownload, directDelete, directList } from '../lib/mtprotoDirect';
import { isIgnored } from '../lib/ignore';
import { renewDest } from '../lib/restoreDest';
import { hasPin } from '../lib/appLock';
import { getBotConfig } from '../lib/botConfig';
import { clearSessionSecrets, loadSessionSecrets, saveSessionSecrets, sessionSecretsKey, withoutSessionSecrets } from '../lib/sessionSecrets';
import { DEFAULT_API_BASE, MAX_CONCURRENT_UPLOADS, TgError, deleteMessage, downloadFile, isLocalServer, uploadFile } from '../lib/telegram';
import { DARK, LIGHT, AVATAR_COLORS, type Palette } from '../lib/theme';

const STORAGE_KEY = 'telecove:v2';
const MB = 1024 * 1024;
export const MAX_AUTO_RETRIES = 4;

function defaultSettings(): Settings {
  return {
    autoBackup: true,
    categories: { photos: true, videos: true, audio: true, documents: true, apps: true, contacts: true, other: true },
    wifiOnly: true,
    chargingOnly: false,
    schedule: 'instant',
    theme: 'dark',
    notifications: true,
    apiBase: DEFAULT_API_BASE,
    mediaScan: false,
    ignore: ['.tmp', '.part', '.crdownload', 'node_modules', '.git'],
    restoreDest: 'default',
    restoreConflict: 'ask',
    lockTimeout: 0,
    biometric: false,
  };
}

function initialState(): AppState {
  return {
    hydrated: false,
    session: null,
    settings: defaultSettings(),
    sources: [],
    cloud: [],
    queue: [],
    activity: [],
    deletedIds: [],
    scanIn: 15,
    toast: null,
    env: { network: 'unknown', charging: null, online: true },
    watchName: null,
    watchPending: null,
    deletePending: [],
    lastDailyRun: null,
    scan: { inaccessible: [], permissions: [], at: null },
    ignored: { count: 0, bytes: 0 },
    locked: false,
    pinSet: false,
    botConfig: null,
  };
}

function makeQueueItem(f: SourceFile, mode: 'auto' | 'manual', direction: 'backup' | 'restore', fileId?: string): QueueItem {
  return {
    id: uid(),
    sourceId: f.id,
    name: f.name,
    category: f.category,
    size: f.size,
    progress: 0,
    speed: 0,
    status: 'queued',
    mode,
    direction,
    fileId,
  };
}

function constraint(q: QueueItem, s: AppState): string | null {
  if (!s.env.online) return 'অফলাইন — নেটওয়ার্কের অপেক্ষায়';
  if (q.mode === 'manual' || q.direction === 'restore') return null;
  if (s.settings.wifiOnly && s.env.network === 'cellular') return 'ওয়াই-ফাইয়ের অপেক্ষায় (এখন মোবাইল ডেটা)';
  if (s.settings.chargingOnly && s.env.charging === false) return 'চার্জিংয়ের অপেক্ষায়';
  return null;
}

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'HYDRATE': {
      const base = initialState();
      const s = action.saved || {};
      return {
        ...base,
        ...s,
        settings: { ...base.settings, ...(s.settings || {}), categories: { ...base.settings.categories, ...(s.settings?.categories || {}) } },
        queue: (s.queue || []).map((q) => (q.status === 'uploading' || (q.status === 'waiting' && !q.conflict && !q.needsPermission) ? { ...q, status: 'queued' as const, progress: 0 } : q)),
        deletePending: [],
        hydrated: true,
        toast: null,
        scanIn: 8,
      };
    }

    case 'LOGIN': {
      const entry: ActivityEntry = { id: uid(), type: 'system', title: 'টেলিগ্রাম অ্যাকাউন্ট সংযুক্ত হয়েছে', subtitle: `@${action.session.botUsername} • চ্যাট ${action.session.chatId}`, at: Date.now() };
      return {
        ...state,
        session: action.session,
        settings: { ...state.settings, apiBase: action.session.apiBase },
        activity: [entry, ...state.activity].slice(0, 250),
        scanIn: 5,
        toast: { id: uid(), text: `স্বাগতম, ${action.session.name.split(' ')[0]}! আসল টেলিগ্রাম ক্লাউড প্রস্তুত ☁️`, kind: 'success', ttl: 3.5 },
      };
    }

    case 'LOGOUT':
      return { ...state, session: null, toast: null, queue: [] };

    case 'TICK': {
      const now = Date.now();
      let toast = state.toast ? { ...state.toast, ttl: state.toast.ttl - action.dt } : null;
      if (toast && toast.ttl <= 0) toast = null;
      let queue = state.queue.filter((q) => !(q.status === 'done' && q.finishedAt && now - q.finishedAt > 18000));
      queue = queue.map((q) => (q.status === 'waiting' && !q.conflict && !q.needsPermission && !constraint(q, state) ? { ...q, status: 'queued' as const, waitReason: undefined } : q));
      // অটো-রিট্রই: ব্যাকঅফ সময় পার হলে নিজে থেকেই আবার কিউতে
      queue = queue.map((q) => (q.status === 'error' && q.retryAt && now >= q.retryAt ? { ...q, status: 'queued' as const, retries: (q.retries || 0) + 1, retryAt: undefined, error: undefined, progress: 0 } : q));
      let scanIn = state.scanIn;
      if (state.session) {
        if (state.settings.schedule === 'daily') {
          // ঘড়ি-ভিত্তিক: রাত ২:০০ পার হলে ও ক্যাচ-আপ বাকি থাকলে সাথে সাথে ট্রিগার
          scanIn = dailyDue(state.lastDailyRun, now) ? 0 : Math.ceil((nextDailyRun(now) - now) / 1000);
        } else {
          scanIn = state.scanIn - action.dt;
        }
      }
      return { ...state, toast, queue, scanIn };
    }

    case 'SCAN_RESET': {
      const now = Date.now();
      const scanIn =
        state.settings.schedule === 'daily'
          ? dailyDue(state.lastDailyRun, now)
            ? 0
            : Math.ceil((nextDailyRun(now) - now) / 1000)
          : SCHEDULES[state.settings.schedule].seconds;
      return { ...state, scanIn };
    }

    case 'BATCH_SUMMARY': {
      const entry: ActivityEntry = { id: uid(), type: 'system', title: `ব্যাচ সারাংশ: ${action.ok}টি সফল, ${action.fail}টি ব্যর্থ`, subtitle: `${formatBytes(action.bytes)} ব্যাকআপ হয়েছে`, size: action.bytes, at: Date.now() };
      return { ...state, activity: [entry, ...state.activity].slice(0, 250) };
    }

    case 'DAILY_DONE': {
      const entry: ActivityEntry = { id: uid(), type: 'system', title: 'দৈনিক ব্যাকআপ রান শুরু (রাত ২:০০ শিডিউল)', subtitle: 'ঘড়ি-ভিত্তিক ট্রিগার, ক্যাচ-আপসহ', at: action.at };
      return { ...state, lastDailyRun: action.at, activity: [entry, ...state.activity].slice(0, 250), toast: { id: uid(), text: 'দৈনিক ব্যাকআপ রান শুরু হয়েছে', kind: 'info', ttl: 3 } };
    }

    case 'UPDATE_SETTINGS':
      return { ...state, settings: { ...state.settings, ...action.patch } };

    case 'TOGGLE_CATEGORY':
      return { ...state, settings: { ...state.settings, categories: { ...state.settings.categories, [action.cat]: !state.settings.categories[action.cat] } } };

    case 'TOGGLE_AUTO': {
      const on = !state.settings.autoBackup;
      const entry: ActivityEntry = { id: uid(), type: 'system', title: on ? 'অটো ব্যাকআপ চালু হয়েছে' : 'অটো ব্যাকআপ বন্ধ হয়েছে', at: Date.now() };
      return {
        ...state,
        settings: { ...state.settings, autoBackup: on },
        scanIn: on ? 3 : state.scanIn,
        activity: [entry, ...state.activity].slice(0, 250),
        toast: { id: uid(), text: on ? 'অটো ব্যাকআপ চালু — ওয়াচ-করা ফোল্ডারের নতুন ফাইল নিজে থেকেই যাবে' : 'অটো ব্যাকআপ বন্ধ', kind: 'info', ttl: 3 },
      };
    }

    case 'REGISTER_FILES': {
      // ignore ফিল্টার: বাদ-দেওয়া প্যাটার্নের ফাইল রেজিস্টার/কিউ হবে না
      const files = action.files.filter((f) => !isIgnored(f.name, f.path, state.settings.ignore));
      const skippedFiles = action.files.filter((f) => isIgnored(f.name, f.path, state.settings.ignore));
      const ignored = { count: state.ignored.count + skippedFiles.length, bytes: state.ignored.bytes + skippedFiles.reduce((a, b) => a + b.size, 0) };
      const byId = new Map(state.sources.map((s) => [s.id, s]));
      for (const f of files) byId.set(f.id, { ...byId.get(f.id), ...f });
      const sources = [...byId.values()];
      const inCloud = new Set(state.cloud.map((c) => c.sourceId));
      const inQueue = new Set(state.queue.filter((q) => q.direction === 'backup').map((q) => q.sourceId));
      const deleted = new Set(state.deletedIds);
      const fresh = files.filter(
        (f) =>
          !inCloud.has(f.id) &&
          !inQueue.has(f.id) &&
          (action.mode === 'manual' || (!deleted.has(f.id) && state.settings.categories[f.category] && state.settings.autoBackup)),
      );
      if (fresh.length === 0) {
        if (action.mode === 'manual') return { ...state, sources, ignored, toast: { id: uid(), text: 'ব্যাকআপ করার মতো নতুন ফাইল নেই', kind: 'info', ttl: 3 } };
        return { ...state, sources, ignored };
      }
      const ids = new Set(fresh.map((f) => f.id));
      const entry: ActivityEntry = {
        id: uid(),
        type: action.mode === 'manual' ? 'system' : 'scan',
        title: action.mode === 'manual' ? `ম্যানুয়াল ব্যাকআপ শুরু — ${fresh.length}টি ফাইল` : `অটো-স্ক্যান: ${fresh.length}টি নতুন ফাইল পাওয়া গেছে`,
        subtitle: action.mode === 'manual' ? 'ফাইল পিকার/ডিভাইস থেকে' : 'ওয়াচ-করা ফোল্ডার থেকে',
        at: Date.now(),
      };
      return {
        ...state,
        sources,
        queue: [...state.queue, ...fresh.map((f) => makeQueueItem(f, action.mode, 'backup'))],
        deletedIds: action.mode === 'manual' ? state.deletedIds.filter((id) => !ids.has(id)) : state.deletedIds,
        ignored,
        activity: [entry, ...state.activity].slice(0, 250),
        toast: { id: uid(), text: `${fresh.length}টি ফাইল ব্যাকআপ কিউতে যুক্ত হয়েছে`, kind: 'success', ttl: 3 },
      };
    }

    case 'WATCH_SET':
      return { ...state, watchName: action.name };

    case 'SCAN_REPORT':
      return { ...state, scan: action.report };

    case 'ITEM_SKIPPED': {
      const item = state.queue.find((q) => q.id === action.id);
      const entry: ActivityEntry = { id: uid(), type: 'system', title: `রিস্টোর বাদ: ${item?.name || ''}`, subtitle: 'একই নামের ফাইল আগে থেকেই আছে', at: Date.now() };
      return { ...state, activity: [entry, ...state.activity].slice(0, 250), queue: state.queue.map((q) => (q.id === action.id ? { ...q, status: 'done' as const, skipped: true, progress: 100, finishedAt: Date.now() } : q)) };
    }

    case 'ITEM_CONFLICT':
      return { ...state, queue: state.queue.map((q) => (q.id === action.id ? { ...q, status: 'waiting' as const, conflict: true, waitReason: 'একই নামের ফাইল আছে — নিচে সিদ্ধান্ত বেছে নিন' } : q)) };

    case 'RESOLVE_CONFLICT':
      return { ...state, queue: state.queue.map((q) => (q.id === action.id ? { ...q, status: 'queued' as const, conflict: false, conflictChoice: action.choice, waitReason: undefined, progress: 0 } : q)) };

    case 'ITEM_NEEDS_PERM':
      return { ...state, queue: state.queue.map((q) => (q.id === action.id ? { ...q, status: 'waiting' as const, needsPermission: true, waitReason: 'গন্তব্য ফোল্ডারের অনুমতি নবায়ন করুন' } : q)) };

    case 'RENEW_DEST_DONE': {
      if (action.ok) {
        return { ...state, queue: state.queue.map((q) => (q.needsPermission ? { ...q, status: 'queued' as const, needsPermission: false, waitReason: undefined, progress: 0 } : q)), toast: { id: uid(), text: 'গন্তব্য অনুমতি নবায়ন হয়েছে — রিস্টোর আবার চলছে', kind: 'success', ttl: 3 } };
      }
      if (action.missing) {
        return { ...state, queue: state.queue.map((q) => (q.needsPermission ? { ...q, status: 'error' as const, needsPermission: false, error: 'গন্তব্য ফোল্ডার হ্যান্ডেল নেই — সেটিংসে আবার ফোল্ডার বাছাই করুন' } : q)), toast: { id: uid(), text: 'গন্তব্য ফোল্ডার নেই — সেটিংসে আবার বাছাই করুন', kind: 'info', ttl: 4 } };
      }
      return { ...state, toast: { id: uid(), text: 'অনুমতি দেওয়া হয়নি — বাটন চেপে আবার চেষ্টা করুন', kind: 'error', ttl: 4 } };
    }

    case 'RETRY_FAILED':
      return {
        ...state,
        queue: state.queue.map((q) => (q.status === 'error' ? { ...q, status: 'queued' as const, error: undefined, retryAt: undefined, retries: 0, progress: 0 } : q)),
        toast: { id: uid(), text: 'সব ব্যর্থ ফাইল আবার কিউতে যুক্ত হয়েছে', kind: 'success', ttl: 3 },
      };

    case 'WATCH_PENDING':
      return { ...state, watchPending: action.name };

    case 'START_BACKUP': {
      const inCloud = new Set(state.cloud.map((c) => c.sourceId));
      const inQueue = new Set(state.queue.filter((q) => q.direction === 'backup').map((q) => q.sourceId));
      let eligible = state.sources.filter((d) => !inCloud.has(d.id) && !inQueue.has(d.id));
      if (action.categories) eligible = eligible.filter((d) => action.categories!.includes(d.category));
      if (eligible.length === 0) {
        return { ...state, toast: { id: uid(), text: 'ব্যাকআপ করার মতো নতুন ফাইল নেই — সব ক্লাউডে আছে ☁️', kind: 'info', ttl: 3 } };
      }
      const ids = new Set(eligible.map((d) => d.id));
      const entry: ActivityEntry = { id: uid(), type: 'system', title: `ম্যানুয়াল ব্যাকআপ শুরু — ${eligible.length}টি ফাইল`, at: Date.now() };
      return {
        ...state,
        queue: [...state.queue, ...eligible.map((d) => makeQueueItem(d, 'manual', 'backup'))],
        deletedIds: state.deletedIds.filter((id) => !ids.has(id)),
        activity: [entry, ...state.activity].slice(0, 250),
        toast: { id: uid(), text: `${eligible.length}টি ফাইল ব্যাকআপ কিউতে যুক্ত হয়েছে`, kind: 'success', ttl: 3 },
      };
    }

    case 'ITEM_START':
      return { ...state, queue: state.queue.map((q) => (q.id === action.id ? { ...q, status: 'uploading' as const, waitReason: undefined, error: undefined } : q)) };

    case 'ITEM_WAIT':
      return { ...state, queue: state.queue.map((q) => (q.id === action.id ? { ...q, status: 'waiting' as const, waitReason: action.reason } : q)) };

    case 'ITEM_PROGRESS':
      return { ...state, queue: state.queue.map((q) => (q.id === action.id ? { ...q, progress: action.progress, speed: action.speed } : q)) };

    case 'ITEM_DONE': {
      const item = state.queue.find((q) => q.id === action.id);
      if (!item) return state;
      let cloud = state.cloud;
      let activity = state.activity;
      const now = Date.now();
      if (item.direction === 'backup' && action.msgId && action.fileId) {
        const cf: CloudFile = { id: uid(), sourceId: item.sourceId, name: item.name, category: item.category, size: item.size, uploadedAt: now, msgId: action.msgId, fileId: action.fileId, chatId: action.chatId };
        cloud = [...cloud, cf];
        activity = [{ id: uid(), type: 'backup' as const, title: item.name, subtitle: `${item.mode === 'auto' ? 'অটো' : 'ম্যানুয়াল'} ব্যাকআপ • টেলিগ্রাম মেসেজ #${action.msgId}`, category: item.category, size: item.size, at: now }, ...activity].slice(0, 250);
      } else if (item.direction === 'restore') {
        cloud = cloud.map((c) => (c.sourceId === item.sourceId ? { ...c, restoredAt: now } : c));
        activity = [{ id: uid(), type: 'restore' as const, title: item.name, subtitle: 'ডিভাইসে ডাউনলোড সম্পন্ন', category: item.category, size: item.size, at: now }, ...activity].slice(0, 250);
      }
      return { ...state, cloud, activity, queue: state.queue.map((q) => (q.id === action.id ? { ...q, status: 'done' as const, progress: 100, finishedAt: now } : q)) };
    }

    case 'ITEM_ERROR': {
      const item = state.queue.find((q) => q.id === action.id);
      const activity = item
        ? [{ id: uid(), type: 'error' as const, title: `ব্যর্থ: ${item.name}`, subtitle: action.error, category: item.category, size: item.size, at: Date.now() }, ...state.activity].slice(0, 250)
        : state.activity;
      return {
        ...state,
        activity,
        queue: state.queue.map((q) => {
          if (q.id !== action.id) return q;
          const retries = q.retries || 0;
          // এক্সপোনেনশিয়াল ব্যাকঅফ: ৫s → ১০s → ২০s → ৪০s (সর্বোচ্চ ৬০s); ৪ বারের পর ম্যানুয়াল রিট্রই
          const retryAt = retries < MAX_AUTO_RETRIES ? Date.now() + Math.min(60000, 5000 * Math.pow(2, retries)) : undefined;
          return { ...q, status: 'error' as const, error: action.error, retryAt };
        }),
      };
    }

    case 'PAUSE_ITEM':
      return { ...state, queue: state.queue.map((q) => (q.id === action.id && (q.status === 'uploading' || q.status === 'queued' || q.status === 'waiting') ? { ...q, status: 'paused' as const, autoPaused: undefined } : q)) };

    case 'RESUME_ITEM':
      return { ...state, queue: state.queue.map((q) => (q.id === action.id && (q.status === 'paused' || q.status === 'error') ? { ...q, status: 'queued' as const, error: undefined, progress: 0, retries: 0, retryAt: undefined } : q)) };

    case 'CANCEL_ITEM':
      return { ...state, queue: state.queue.filter((q) => q.id !== action.id) };

    case 'PAUSE_ALL':
      return {
        ...state,
        queue: state.queue.map((q) => (q.status === 'uploading' || q.status === 'queued' || q.status === 'waiting' ? { ...q, status: 'paused' as const } : q)),
        toast: { id: uid(), text: 'সব ট্রান্সফার বিরতিতে রাখা হয়েছে', kind: 'info', ttl: 2.5 },
      };

    case 'RESUME_ALL':
      return {
        ...state,
        queue: state.queue.map((q) => (q.status === 'paused' ? { ...q, status: 'queued' as const, progress: 0 } : q)),
        toast: { id: uid(), text: 'ট্রান্সফার আবার শুরু হয়েছে', kind: 'success', ttl: 2.5 },
      };

    case 'CLEAR_DONE':
      return { ...state, queue: state.queue.filter((q) => q.status !== 'done') };

    case 'RESTORE_FILES': {
      const files = state.cloud.filter((c) => action.cloudIds.includes(c.id));
      const busy = new Set(state.queue.filter((q) => q.direction === 'restore' && q.status !== 'done' && q.status !== 'error').map((q) => q.sourceId));
      const toAdd = files.filter((f) => !busy.has(f.sourceId));
      if (toAdd.length === 0) return state;
      return {
        ...state,
        queue: [...state.queue, ...toAdd.map((f) => makeQueueItem({ id: f.sourceId, name: f.name, category: f.category, size: f.size, createdAt: f.uploadedAt, lastModified: f.uploadedAt, source: 'watch' }, 'manual', 'restore', f.fileId))],
        toast: { id: uid(), text: `${toAdd.length}টি ফাইল টেলিগ্রাম থেকে ডাউনলোড হচ্ছে…`, kind: 'info', ttl: 3 },
      };
    }

    case 'DELETE_FILES':
      return { ...state, deletePending: [...new Set([...state.deletePending, ...action.cloudIds])] };

    case 'DELETE_DONE': {
      if (action.error) {
        return { ...state, deletePending: [], toast: { id: uid(), text: `ডিলিট ব্যর্থ: ${action.error}`, kind: 'error', ttl: 4 } };
      }
      const removed = state.cloud.filter((c) => action.ids.includes(c.id));
      const totalSize = removed.reduce((a, b) => a + b.size, 0);
      const entry: ActivityEntry = { id: uid(), type: 'delete', title: `${removed.length}টি ফাইল টেলিগ্রাম থেকে ডিলিট`, subtitle: removed.length === 1 ? removed[0].name : undefined, size: totalSize, at: Date.now() };
      return {
        ...state,
        cloud: state.cloud.filter((c) => !action.ids.includes(c.id)),
        deletedIds: [...new Set([...state.deletedIds, ...removed.map((r) => r.sourceId)])],
        deletePending: [],
        activity: [entry, ...state.activity].slice(0, 250),
        toast: { id: uid(), text: `${removed.length}টি ফাইল টেলিগ্রাম ক্লাউড থেকে মুছে ফেলা হয়েছে`, kind: 'success', ttl: 3 },
      };
    }

    case 'CLEAR_ACTIVITY':
      return { ...state, activity: [], toast: { id: uid(), text: 'অ্যাক্টিভিটি লগ মুছে ফেলা হয়েছে', kind: 'success', ttl: 2.5 } };

    case 'IMPORT_LOG': {
      const byId = new Map(state.activity.map((e) => [e.id, e]));
      let added = 0;
      for (const e of action.entries) {
        if (!byId.has(e.id)) {
          byId.set(e.id, e);
          added += 1;
        }
      }
      const merged = [...byId.values()].sort((a, b) => b.at - a.at).slice(0, 250);
      const entry: ActivityEntry = { id: uid(), type: 'system', title: `লগ ইমপোর্ট: ${added}টি এন্ট্রি যুক্ত`, subtitle: 'JSON ব্যাকআপ থেকে', at: Date.now() };
      return {
        ...state,
        activity: [entry, ...merged].slice(0, 250),
        toast: { id: uid(), text: added > 0 ? `লগ ইমপোর্ট সম্পন্ন — ${added}টি এন্ট্রি যুক্ত` : 'লগ আপ টু ডেট — নতুন এন্ট্রি নেই', kind: 'success', ttl: 3 },
      };
    }

    case 'EDIT_PROFILE': {
      if (!state.session) return state;
      return { ...state, session: { ...state.session, name: action.name }, toast: { id: uid(), text: 'প্রোফাইল আপডেট হয়েছে', kind: 'success', ttl: 2.5 } };
    }

    case 'REFRESH_INDEX': {
      // vault ও Saved Messages-এর msgId একই হতে পারে — তাই ফাইল-রেফারেন্স দিয়ে ডিডুপ
      const keyOf = (c: CloudFile) => c.fileId || String(c.msgId);
      const byRef = new Map(state.cloud.map((c) => [keyOf(c), c]));
      let added = 0;
      for (const f of action.files) {
        if (typeof f?.msgId !== 'number') continue;
        const k = keyOf(f);
        if (!byRef.has(k)) {
          byRef.set(k, f);
          added += 1;
        }
      }
      const entry: ActivityEntry = { id: uid(), type: 'scan', title: `Saved Messages রিফ্রেশ: ${added}টি নতুন ফাইল`, subtitle: 'টেলিগ্রাম ক্লাউড থেকে ইনডেক্স হালনাগাদ', at: Date.now() };
      return {
        ...state,
        cloud: [...byRef.values()],
        activity: [entry, ...state.activity].slice(0, 250),
        toast: { id: uid(), text: added > 0 ? `রিফ্রেশ সম্পন্ন — ${added}টি ফাইল ড্রাইভে যুক্ত` : 'ইনডেক্স আপ টু ডেট — নতুন ফাইল নেই', kind: 'success', ttl: 3 },
      };
    }

    case 'IMPORT_INDEX': {
      const byMsg = new Map(state.cloud.map((c) => [c.msgId, c]));
      let added = 0;
      for (const f of action.payload.cloud || []) {
        if (typeof f?.msgId !== 'number' || !f?.fileId) continue;
        if (!byMsg.has(f.msgId)) {
          byMsg.set(f.msgId, { ...f, id: f.id || uid() });
          added += 1;
        }
      }
      const srcById = new Map(state.sources.map((s) => [s.id, s]));
      for (const s of action.payload.sources || []) if (s?.id && !srcById.has(s.id)) srcById.set(s.id, s);
      const entry: ActivityEntry = { id: uid(), type: 'system', title: `ইনডেক্স ইমপোর্ট: ${added}টি ফাইল যুক্ত`, subtitle: 'JSON ব্যাকআপ থেকে', at: Date.now() };
      return {
        ...state,
        cloud: [...byMsg.values()],
        sources: [...srcById.values()],
        deletedIds: [...new Set([...state.deletedIds, ...(action.payload.deletedIds || [])])],
        activity: [entry, ...state.activity].slice(0, 250),
        toast: { id: uid(), text: `ইমপোর্ট সম্পন্ন — ${added}টি নতুন ফাইল ইনডেক্সে যুক্ত`, kind: 'success', ttl: 3.5 },
      };
    }

    case 'RESET_INDEX': {
      const entry: ActivityEntry = { id: uid(), type: 'system', title: 'ড্রাইভ ইনডেক্স রিসেট — টেলিগ্রামের ফাইল অক্ষত', at: Date.now() };
      return {
        ...state,
        cloud: [],
        queue: [],
        deletedIds: [],
        activity: [entry],
        toast: { id: uid(), text: 'লোকাল ইনডেক্স রিসেট হয়েছে (টেলিগ্রামের ফাইল মুছেনি)', kind: 'success', ttl: 3.5 },
      };
    }

    case 'LOCK':
      return { ...state, locked: true };

    case 'UNLOCK':
      return { ...state, locked: false };

    case 'PIN_CHANGED':
      return { ...state, pinSet: action.on, locked: action.on ? state.locked : false };

    case 'BOT_CONFIG':
      return { ...state, botConfig: action.config };

    case 'ENV': {
      const prev = state.env;
      const next = action.env;
      let queue = state.queue;
      let toast = state.toast;
      if (prev.online && !next.online) {
        // নেটওয়ার্ক গেলে চলমান সব ট্রান্সফার অটো-পজ (ম্যানুয়াল পজ থেকে আলাদা চিহ্নিত)
        queue = queue.map((q) => (q.status === 'uploading' || q.status === 'queued' || q.status === 'waiting' ? { ...q, status: 'paused' as const, autoPaused: true } : q));
        toast = { id: uid(), text: 'নেটওয়ার্ক নেই — চলমান ট্রান্সফার অটো-পজ হয়েছে', kind: 'info', ttl: 3.5 };
      } else if (!prev.online && next.online) {
        // নেটওয়ার্ক ফিরলে শুধু অটো-পজগুলো অটো-রিজিউম; ম্যানুয়াল পজ অক্ষত
        queue = queue.map((q) => (q.status === 'paused' && q.autoPaused ? { ...q, status: 'queued' as const, autoPaused: undefined, progress: 0 } : q));
        queue = queue.map((q) => (q.status === 'error' && q.retryAt ? { ...q, retryAt: Date.now() } : q));
        toast = { id: uid(), text: 'নেটওয়ার্ক ফিরেছে — ট্রান্সফার অটো-রিজিউম হয়েছে', kind: 'success', ttl: 3.5 };
      } else {
        const recovered = (prev.network === 'unknown' || prev.network === 'cellular') && (next.network === 'wifi' || next.network === 'other');
        if (recovered) queue = queue.map((q) => (q.status === 'error' && q.retryAt ? { ...q, retryAt: Date.now() } : q));
      }
      return { ...state, env: next, queue, toast };
    }

    case 'TOAST':
      return { ...state, toast: { id: uid(), text: action.text, kind: action.kind || 'info', ttl: action.ttl ?? 3 } };

    case 'DISMISS_TOAST':
      return { ...state, toast: null };

    default:
      return state;
  }
}

// ─── Context ───
interface Ctx {
  state: AppState;
  dispatch: React.Dispatch<Action>;
  pickAndQueue: () => Promise<void>;
  startWatchAndScan: () => Promise<void>;
  stopWatchAndClear: () => Promise<void>;
  renewWatchAndScan: () => Promise<void>;
  renewDestAndRetry: () => Promise<void>;
  refreshIndex: () => Promise<void>;
}

const AppContext = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, initialState);
  const started = useRef<Set<string>>(new Set());
  const pausedRef = useRef<Set<string>>(new Set());
  const liveRef = useRef<Set<string>>(new Set());
  const stateRef = useRef(state);
  stateRef.current = state;

  // হাইড্রেশন + আগের ওয়াচ-ফোল্ডার ফিরিয়ে আনা
  useEffect(() => {
    (async () => {
      let saved: Partial<AppState> = {};
      try {
        const raw = (await AsyncStorage.getItem(STORAGE_KEY)) || (await AsyncStorage.getItem('teledrive:v2'));
        if (raw) saved = JSON.parse(raw);
      } catch {
        saved = {};
      }
      // সিক্রেট (টোকেন/api_hash/session string) SecureStore থেকে ফিরিয়ে আনি
      if (saved.session) {
        saved.session = { ...saved.session, ...(await loadSessionSecrets(saved.session)) };
      }
      dispatch({ type: 'HYDRATE', saved });
      const name = await loadWatch();
      if (name) {
        dispatch({ type: 'WATCH_SET', name });
        dispatch({ type: 'WATCH_PENDING', name: null });
        try {
          const { files } = await scanWatch();
          dispatch({ type: 'REGISTER_FILES', files, mode: 'auto' });
        } catch {
          dispatch({ type: 'TOAST', text: 'ওয়াচ-ফোল্ডার স্ক্যান করা যায়নি', kind: 'error' });
        }
      } else {
        dispatch({ type: 'WATCH_PENDING', name: watchPendingName() || (saved.watchPending ?? null) });
      }
      const pin = await hasPin();
      if (pin) {
        dispatch({ type: 'PIN_CHANGED', on: true });
        dispatch({ type: 'LOCK' });
      }
      dispatch({ type: 'BOT_CONFIG', config: await getBotConfig() });
    })();
  }, []);

  // session বদলালে/লগআউটে আগের সিক্রেট (টোকেন, api_hash, session string/id) মুছে ফেলি
  const prevSessionRef = useRef<Session | null>(null);
  useEffect(() => {
    if (!state.hydrated) return;
    const prev = prevSessionRef.current;
    const next = state.session;
    prevSessionRef.current = next;
    if (!prev) return;
    if (!next || sessionSecretsKey(prev) !== sessionSecretsKey(next)) {
      void clearSessionSecrets(prev).catch(() => {});
    }
  }, [state.hydrated, state.session]);

  // সেশন বদলালেই সাথে সাথে সিক্রেট সেভ করি — debounce-এর সাথে race এড়াতে
  const savedSessionRef = useRef<Session | null>(null);
  useEffect(() => {
    if (!state.hydrated) return;
    const s = state.session;
    if (s === savedSessionRef.current) return;
    savedSessionRef.current = s;
    if (s) void saveSessionSecrets(s).catch(() => {});
  }, [state.hydrated, state.session]);

  // নিষ্ক্রিয়তা টাইমআউট: নির্ধারিত মিনিট কোনো ইনপুট না এলে অটো-লক
  const lastActivity = useRef(Date.now());
  useEffect(() => {
    if (!state.hydrated) return;
    const bump = () => {
      lastActivity.current = Date.now();
    };
    if (Platform.OS === 'web') {
      window.addEventListener('pointerdown', bump);
      window.addEventListener('keydown', bump);
      window.addEventListener('touchstart', bump);
    }
    const iv = setInterval(() => {
      const s = stateRef.current;
      if (s.locked) {
        lastActivity.current = Date.now();
        return;
      }
      if (s.pinSet && s.settings.lockTimeout > 0 && Date.now() - lastActivity.current > s.settings.lockTimeout * 60000) {
        dispatch({ type: 'LOCK' });
      }
    }, 5000);
    return () => {
      if (Platform.OS === 'web') {
        window.removeEventListener('pointerdown', bump);
        window.removeEventListener('keydown', bump);
        window.removeEventListener('touchstart', bump);
      }
      clearInterval(iv);
    };
  }, [state.hydrated]);

  // লঞ্চ ও রিজিউমে লক গেট: ব্যাকগ্রাউন্ড থেকে ফিরলে PIN চাইবে
  useEffect(() => {
    if (!state.hydrated) return;
    let hidden = false;
    const relock = () => {
      hidden = false;
      void hasPin().then((p) => {
        if (p) dispatch({ type: 'LOCK' });
      });
    };
    const onVis = () => {
      if (document.visibilityState === 'hidden') hidden = true;
      else if (hidden) relock();
    };
    if (Platform.OS === 'web') document.addEventListener('visibilitychange', onVis);
    const sub = RNAppState.addEventListener('change', (s) => {
      if (s === 'background' || s === 'inactive') hidden = true;
      else if (s === 'active' && hidden) relock();
    });
    return () => {
      if (Platform.OS === 'web') document.removeEventListener('visibilitychange', onVis);
      sub.remove();
    };
  }, [state.hydrated]);

  // সংরক্ষণ (ডিবাউন্সড)
  useEffect(() => {
    if (!state.hydrated) return;
    const t = setTimeout(() => {
      const { session, settings, sources, cloud, queue, activity, deletedIds, watchName, watchPending, lastDailyRun, scan, ignored } = state;
      const safeQueue = queue.map((q) => (q.status === 'uploading' || (q.status === 'waiting' && !q.conflict && !q.needsPermission) ? { ...q, status: 'queued' as const, progress: 0 } : q));
      const safeSession = session ? withoutSessionSecrets(session) : null;
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ session: safeSession, settings, sources, cloud, queue: safeQueue, activity: activity.slice(0, 200), deletedIds, watchName, watchPending, lastDailyRun, scan, ignored })).catch(() => {});
    }, 350);
    return () => clearTimeout(t);
  }, [state]);

  // ইঞ্জিন টিক
  useEffect(() => {
    if (!state.hydrated) return;
    const iv = setInterval(() => dispatch({ type: 'TICK', dt: 0.4 }), 400);
    return () => clearInterval(iv);
  }, [state.hydrated]);

  // আসল নেটওয়ার্ক/ব্যাটারি সেন্সর
  useEffect(() => {
    if (!state.hydrated) return;
    let alive = true;
    const read = () => readEnv().then((env) => alive && dispatch({ type: 'ENV', env }));
    read();
    const iv = setInterval(read, 15000);
    const unwatch = watchEnv(read);
    return () => {
      alive = false;
      clearInterval(iv);
      unwatch();
    };
  }, [state.hydrated]);

  // অটো-স্ক্যান: ওয়াচ-করা ফোল্ডার থেকে আসল নতুন ফাইল
  useEffect(() => {
    if (!state.hydrated || state.scanIn > 0) return;
    dispatch({ type: 'SCAN_RESET' });
    if (state.settings.schedule === 'daily' && dailyDue(state.lastDailyRun, Date.now())) {
      dispatch({ type: 'DAILY_DONE', at: Date.now() });
    }
    if (!state.session) return;
    const jobs: Promise<{ files: SourceFile[]; inaccessible?: { path: string; reason: string }[]; permissions?: { label: string; granted: boolean; note?: string }[] }>[] = [];
    if (hasWatch()) jobs.push(scanWatch());
    if (state.settings.mediaScan && mediaScanSupported()) jobs.push(scanMediaLibrary());
    if (jobs.length === 0) return;
    Promise.all(jobs)
      .then((parts) => {
        const files = parts.flatMap((p) => p.files);
        const inaccessible = parts.flatMap((p) => p.inaccessible || []);
        const permissions = parts.flatMap((p) => p.permissions || []);
        if (!mediaScanSupported()) permissions.push({ label: 'গ্যালারি', granted: false, note: 'ওয়েবে অসমর্থিত — নেটিভ বিল্ডে সমর্থিত' });
        dispatch({ type: 'REGISTER_FILES', files, mode: 'auto' });
        dispatch({ type: 'SCAN_REPORT', report: { inaccessible, permissions, at: Date.now() } });
      })
      .catch(() => dispatch({ type: 'TOAST', text: 'স্ক্যান ব্যর্থ — অনুমতি চেক করুন', kind: 'error' }));
  }, [state.scanIn, state.hydrated, state.session, state.settings.mediaScan]);

  // pause/cancel সিগন্যাল লাইভ ট্রান্সফারে পৌঁছে দেওয়া
  useEffect(() => {
    pausedRef.current = new Set(state.queue.filter((q) => q.status === 'paused').map((q) => q.id));
    liveRef.current = new Set(state.queue.map((q) => q.id));
  }, [state.queue]);

  // আসল আপলোড/ডাউনলোড অর্কেস্ট্রেশন
  useEffect(() => {
    const session = state.session;
    if (!session) return;
    // botConfig শুধু bot মোডের জন্য; mtproto/direct সেশনে proxy/অ্যাকাউন্টই ব্যবহার হবে
    const bc = !session.mode || session.mode === 'bot' ? state.botConfig : null;
    const cfg = bc
      ? { token: bc.token, apiBase: bc.apiBase }
      : { token: session.botToken, apiBase: state.settings.apiBase, proxy: session.mode === 'mtproto' ? session.proxyUrl : undefined, sessionId: session.sessionId };
    let slots = MAX_CONCURRENT_UPLOADS - state.queue.filter((q) => q.status === 'uploading').length;

    const runTask = async (q: QueueItem) => {
      const abortCheck = () => pausedRef.current.has(q.id) || !liveRef.current.has(q.id);
      let lastT = Date.now();
      let lastB = 0;
      let lastSpeed = 0;
      let lastDispatch = 0;
      const onProgress = (sent: number, total: number) => {
        const now = Date.now();
        const dt = (now - lastT) / 1000;
        if (dt >= 0.25) {
          lastSpeed = (sent - lastB) / MB / dt;
          lastT = now;
          lastB = sent;
        }
        if (now - lastDispatch > 250 || sent >= total) {
          lastDispatch = now;
          dispatch({ type: 'ITEM_PROGRESS', id: q.id, progress: total > 0 ? (sent / total) * 100 : 0, speed: lastSpeed });
        }
      };
      try {
        if (q.direction === 'backup') {
          const src = state.sources.find((s) => s.id === q.sourceId);
          const h = getHandle(q.sourceId) || (src?.uri ? { uri: src.uri, mime: src.mime || 'application/octet-stream', size: src.size } : undefined);
          if (!h) throw new TgError('ফাইলটি এখন অ্যাক্সেসযোগ্য নেই — আবার বাছাই করুন বা ফোল্ডার ওয়াচ চালু করুন', 410);
          if (session.mode === 'direct') {
            if (!h.blob && !h.uri) throw new TgError('ফাইলটি পড়া যাচ্ছে না — আবার বাছাই করুন', 410);
            if (q.size > 2000 * MB) throw new TgError('MTProto সীমা: ২০০০ MB-র বেশি ফাইল সম্ভব নয়', 413);
            const r = await directUpload(
              { apiId: session.apiId!, apiHash: session.apiHash! },
              session.sessionString!,
              { blob: h.blob, uri: h.uri, name: q.name, mime: h.mime, size: q.size || h.size || 0 },
              onProgress,
              abortCheck,
            );
            if (typeof r.size === 'number' && r.size > 0 && q.size > 0 && r.size !== q.size) throw new TgError(`ইন্টিগ্রিটি ভেরিফিকেশন ব্যর্থ: টেলিগ্রাম ${formatBytes(r.size)} ফেরত দিয়েছে, সোর্স ${formatBytes(q.size)}`, 409);
            dispatch({ type: 'ITEM_DONE', id: q.id, msgId: r.msgId, fileId: r.fileId || String(r.msgId), chatId: r.chatId });
            return;
          }
          if (!cfg.proxy && !isLocalServer(cfg) && q.size > 50 * MB) throw new TgError('টেলিগ্রাম সীমা: ৫০ MB-র বেশি আপলোড সম্ভব নয়। সেটিংসে Local Bot API Server যুক্ত করলে ২০০০ MB চলবে', 413);
          if (cfg.proxy && q.size > 2000 * MB) throw new TgError('MTProto সীমা: ২০০০ MB-র বেশি ফাইল সম্ভব নয়', 413);
          const r = await uploadFile(cfg, session.chatId, { blob: h.blob, uri: h.uri, name: q.name, mime: h.mime }, onProgress, abortCheck);
          // ইন্টিগ্রিটি ভেরিফিকেশন: টেলিগ্রামের ফেরত সাইজ ≠ সোর্স সাইজ হলে আসল এরর + অটো-রিট্রই
          if (typeof r.size === 'number' && r.size > 0 && q.size > 0 && r.size !== q.size) {
            throw new TgError(`ইন্টিগ্রিটি ভেরিফিকেশন ব্যর্থ: টেলিগ্রাম ${formatBytes(r.size)} ফেরত দিয়েছে, সোর্স ${formatBytes(q.size)}`, 409);
          }
          dispatch({ type: 'ITEM_DONE', id: q.id, msgId: r.messageId, fileId: r.fileId, chatId: r.chatId });
        } else {
          if (!q.fileId) throw new TgError('ফাইল আইডি নেই — ইনডেক্স পুরনো', 404);
          if (!cfg.proxy && !isLocalServer(cfg) && q.size > 20 * MB) throw new TgError('টেলিগ্রাম সীমা: ২০ MB-র বেশি ডাউনলোড সম্ভব নয়। সেটিংসে Local Bot API Server যুক্ত করুন', 413);
          const res = session.mode === 'direct'
            ? await directDownload({ apiId: session.apiId!, apiHash: session.apiHash! }, session.sessionString!, q.fileId, q.name, onProgress, abortCheck, q.conflictChoice || state.settings.restoreConflict)
            : await downloadFile(cfg, q.fileId, q.name, onProgress, abortCheck, q.conflictChoice || state.settings.restoreConflict);
          if (res.status === 'skipped') dispatch({ type: 'ITEM_SKIPPED', id: q.id });
          else if (res.status === 'conflict') dispatch({ type: 'ITEM_CONFLICT', id: q.id });
          else if (res.status === 'needs-permission') dispatch({ type: 'ITEM_NEEDS_PERM', id: q.id });
          else dispatch({ type: 'ITEM_DONE', id: q.id });
        }
      } catch (e: any) {
        if (e?.message !== '__aborted__') {
          dispatch({ type: 'ITEM_ERROR', id: q.id, error: e?.message || 'অজানা ত্রুটি' });
        }
      } finally {
        started.current.delete(q.id);
      }
    };

    for (const q of state.queue) {
      if (slots <= 0) break;
      if (q.status !== 'queued' || started.current.has(q.id)) continue;
      const c = constraint(q, state);
      if (c) {
        dispatch({ type: 'ITEM_WAIT', id: q.id, reason: c });
        continue;
      }
      started.current.add(q.id);
      dispatch({ type: 'ITEM_START', id: q.id });
      slots -= 1;
      void runTask(q);
    }
  }, [state.queue, state.session, state.env, state.settings, state.botConfig]);

  // আসল ডিলিট অর্কেস্ট্রেশন
  useEffect(() => {
    const session = state.session;
    if (!session || state.deletePending.length === 0) return;
    // botConfig শুধু bot মোডের জন্য; mtproto/direct সেশনে proxy/অ্যাকাউন্টই ব্যবহার হবে
    const bc = !session.mode || session.mode === 'bot' ? state.botConfig : null;
    const cfg = bc
      ? { token: bc.token, apiBase: bc.apiBase }
      : { token: session.botToken, apiBase: state.settings.apiBase, proxy: session.mode === 'mtproto' ? session.proxyUrl : undefined, sessionId: session.sessionId };
    const ids = state.deletePending;
    (async () => {
      const ok: string[] = [];
      let firstError: string | undefined;
      for (const id of ids) {
        const f = stateRef.current.cloud.find((c) => c.id === id);
        if (!f) continue;
        try {
          if (session.mode === 'direct') await directDelete({ apiId: session.apiId!, apiHash: session.apiHash! }, session.sessionString!, [f.fileId || f.msgId]);
          else await deleteMessage(cfg, session.chatId, f.msgId, f.fileId);
          ok.push(id);
        } catch (e: any) {
          firstError = e?.message || 'টেলিগ্রাম ডিলিট প্রত্যাখ্যান করেছে';
          break;
        }
      }
      dispatch({ type: 'DELETE_DONE', ids: ok, error: ok.length === 0 ? firstError : undefined });
    })();
  }, [state.deletePending, state.session, state.settings.apiBase, state.botConfig]);

  // ব্যাচ-সারাংশ নোটিফিকেশন: প্রতি ফাইলে স্প্যাম নয়, ব্যাচ শেষে একটি সারাংশ
  const batch = useRef<{ active: boolean; ids: Set<string>; seenDone: Set<string>; ok: number; bytes: number }>({ active: false, ids: new Set(), seenDone: new Set(), ok: 0, bytes: 0 });
  useEffect(() => {
    const b = batch.current;
    const backups = state.queue.filter((q) => q.direction === 'backup');
    const active = backups.filter((q) => q.status === 'queued' || q.status === 'uploading' || q.status === 'waiting' || q.status === 'paused' || (q.status === 'error' && !!q.retryAt));
    // প্রতি রানে সফল/বাইট জমা করি — শেষ ফাইল done হওয়ার রানেই ব্যাচ শেষ হয়
    for (const q of backups) {
      b.ids.add(q.id);
      if (q.status === 'done' && !b.seenDone.has(q.id)) {
        b.seenDone.add(q.id);
        b.ok += 1;
        b.bytes += q.size;
      }
    }
    if (active.length > 0) {
      if (!b.active) {
        b.active = true;
        b.ids = new Set(active.map((q) => q.id));
        b.seenDone = new Set(backups.filter((q) => q.status === 'done').map((q) => q.id));
        b.ok = 0;
        b.bytes = 0;
      }
      return;
    }
    if (b.active) {
      const fail = backups.filter((q) => b.ids.has(q.id) && q.status === 'error').length;
      const ok = b.ok;
      const bytes = b.bytes;
      b.active = false;
      b.ids = new Set();
      b.seenDone = new Set();
      b.ok = 0;
      b.bytes = 0;
      if (ok + fail > 0) {
        dispatch({ type: 'BATCH_SUMMARY', ok, fail, bytes });
        if (state.settings.notifications && Platform.OS === 'web' && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try {
            new Notification('টেলিকোভ ☁️ ব্যাচ সম্পন্ন', { body: `${ok}টি সফল, ${fail}টি ব্যর্থ • ${formatBytes(bytes)} ব্যাকআপ হয়েছে` });
          } catch {
            // নোটিফিকেশন ব্লকড হলে চুপচাপ
          }
        }
      }
    }
  }, [state.queue, state.settings.notifications]);

  // Saved Messages থেকে আসল ইনডেক্স রিফ্রেশ (MTProto মোড)
  async function refreshIndex(): Promise<void> {
    const s = stateRef.current.session;
    if (!s || (s.mode !== 'mtproto' && s.mode !== 'direct') || (s.mode === 'mtproto' && !s.proxyUrl)) {
      dispatch({ type: 'TOAST', text: 'ইনডেক্স রিফ্রেশ শুধু MTProto (ফোন) লগইনে চলে', kind: 'info' });
      return;
    }
    try {
      const files = s.mode === 'direct'
        ? await directList({ apiId: s.apiId!, apiHash: s.apiHash! }, s.sessionString!, 200)
        : await mtList({ proxy: s.proxyUrl!, sessionId: s.sessionId }, 200);
      const mapped: CloudFile[] = files.map((f) => ({
        id: uid(),
        sourceId: `tg:${f.fileId || f.msgId}`,
        name: f.name,
        category: categoryFromName(f.name),
        size: f.size,
        uploadedAt: f.date || Date.now(),
        msgId: f.msgId,
        fileId: f.fileId || String(f.msgId),
        chatId: f.chatId,
      }));
      dispatch({ type: 'REFRESH_INDEX', files: mapped });
    } catch (e: any) {
      dispatch({ type: 'TOAST', text: `রিফ্রেশ ব্যর্থ: ${e?.message || 'প্রক্সি সাড়া দেয়নি'}`, kind: 'error', ttl: 4 });
    }
  }

  const refreshedFor = useRef<string | null>(null);
  useEffect(() => {
    const s = state.session;
    if (!state.hydrated || !s || (s.mode !== 'mtproto' && s.mode !== 'direct')) return;
    const token = s.mode === 'mtproto' ? s.sessionId : s.sessionString;
    if (!token) return;
    if (refreshedFor.current === token) return;
    refreshedFor.current = token;
    void refreshIndex();
  }, [state.hydrated, state.session]);

  const pickAndQueue = async () => {
    try {
      const files = await pickFiles();
      if (files.length) dispatch({ type: 'REGISTER_FILES', files, mode: 'manual' });
    } catch {
      dispatch({ type: 'TOAST', text: 'ফাইল বাছাই বাতিল বা ব্যর্থ হয়েছে', kind: 'info' });
    }
  };

  const renewWatchAndScan = async () => {
    const r = await renewWatch();
    if (r.ok && r.name) {
      dispatch({ type: 'WATCH_SET', name: r.name });
      dispatch({ type: 'WATCH_PENDING', name: null });
      try {
        const { files } = await scanWatch();
        dispatch({ type: 'REGISTER_FILES', files, mode: 'auto' });
      } catch {
        dispatch({ type: 'TOAST', text: 'ওয়াচ-ফোল্ডার স্ক্যান করা যায়নি', kind: 'error' });
      }
      dispatch({ type: 'TOAST', text: `ওয়াচ অনুমতি নবায়ন হয়েছে: ${r.name}`, kind: 'success', ttl: 3.5 });
    } else if (r.missing) {
      dispatch({ type: 'WATCH_PENDING', name: null });
      dispatch({ type: 'TOAST', text: 'ফোল্ডার হ্যান্ডেল নেই — আবার ফোল্ডার বাছাই করুন', kind: 'info', ttl: 4 });
    } else {
      dispatch({ type: 'TOAST', text: 'অনুমতি দেওয়া হয়নি — বাটন চেপে আবার চেষ্টা করুন', kind: 'error', ttl: 4 });
    }
  };

  const startWatchAndScan = async () => {
    try {
      const name = await startWatch();
      if (!name) {
        dispatch({ type: 'TOAST', text: 'এই ব্রাউজারে ফোল্ডার ওয়াচ নেই — Chrome/Edge ব্যবহার করুন, অথবা ফাইল বাছাই করুন', kind: 'info', ttl: 4 });
        return;
      }
      dispatch({ type: 'WATCH_SET', name });
      dispatch({ type: 'WATCH_PENDING', name: null });
      const { files } = await scanWatch();
      dispatch({ type: 'REGISTER_FILES', files, mode: 'auto' });
      dispatch({ type: 'TOAST', text: `ফোল্ডার ওয়াচ চালু: ${name} (${files.length} ফাইল)`, kind: 'success', ttl: 3.5 });
    } catch {
      dispatch({ type: 'TOAST', text: 'ফোল্ডার অনুমতি দেওয়া হয়নি', kind: 'info' });
    }
  };

  const renewDestAndRetry = async () => {
    const r = await renewDest();
    dispatch({ type: 'RENEW_DEST_DONE', ok: r.ok, missing: r.missing });
  };

  const stopWatchAndClear = async () => {
    await stopWatch();
    dispatch({ type: 'WATCH_SET', name: null });
    dispatch({ type: 'WATCH_PENDING', name: null });
    dispatch({ type: 'TOAST', text: 'ফোল্ডার ওয়াচ বন্ধ হয়েছে', kind: 'info' });
  };

  const value = useMemo(() => ({ state, dispatch, pickAndQueue, startWatchAndScan, stopWatchAndClear, renewWatchAndScan, renewDestAndRetry, refreshIndex }), [state]);
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): Ctx {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

export function useTheme(): Palette {
  const { state } = useApp();
  const scheme = useColorScheme();
  const mode = state.settings.theme;
  const dark = mode === 'dark' || (mode === 'system' && scheme !== 'light');
  return dark ? DARK : LIGHT;
}

export interface Stats {
  cloudSize: number;
  cloudCount: number;
  byCat: Record<Category, { count: number; size: number }>;
  deviceByCat: Record<Category, { count: number; size: number }>;
  pendingFiles: SourceFile[];
  pendingSize: number;
  eligibleCount: number;
  activeUploads: QueueItem[];
  queueActive: QueueItem[];
  doneItems: QueueItem[];
  batchPct: number;
  batchActive: boolean;
  liveSpeed: number; // MB/s — কিউয়ের আসল প্রগ্রেস থেকে সমষ্টিগত
  etaSeconds: number | null;
  foundCount: number;
  foundBytes: number;
  selectedCount: number;
  selectedBytes: number;
  doneFiles: number;
  doneBytes: number;
  failedCount: number;
  failedBytes: number;
  ignoredCount: number;
  ignoredBytes: number;
  filesPct: number;
  bytesPct: number;
  currentFile: string | null;
}

export function useStats(): Stats {
  const { state } = useApp();
  return useMemo(() => {
    const byCat = {} as Stats['byCat'];
    const deviceByCat = {} as Stats['deviceByCat'];
    (['photos', 'videos', 'audio', 'documents', 'apps', 'contacts', 'other'] as Category[]).forEach((c) => {
      byCat[c] = { count: 0, size: 0 };
      deviceByCat[c] = { count: 0, size: 0 };
    });
    let cloudSize = 0;
    for (const f of state.cloud) {
      cloudSize += f.size;
      byCat[f.category].count += 1;
      byCat[f.category].size += f.size;
    }
    for (const d of state.sources) {
      deviceByCat[d.category].count += 1;
      deviceByCat[d.category].size += d.size;
    }
    const inCloud = new Set(state.cloud.map((c) => c.sourceId));
    const inQueue = new Set(state.queue.filter((q) => q.direction === 'backup').map((q) => q.sourceId));
    const deleted = new Set(state.deletedIds);
    const pendingFiles = state.sources.filter((d) => !inCloud.has(d.id));
    const pendingSize = pendingFiles.reduce((a, b) => a + b.size, 0);
    const eligibleCount = pendingFiles.filter((d) => !inQueue.has(d.id) && !deleted.has(d.id)).length;
    const activeUploads = state.queue.filter((q) => q.status === 'uploading');
    const liveSpeed = activeUploads.reduce((a, b) => a + b.speed, 0);
    const selectedCount = state.sources.length;
    const selectedBytes = state.sources.reduce((a, b) => a + b.size, 0);
    const doneList = state.sources.filter((s) => inCloud.has(s.id));
    const doneFiles = doneList.length;
    const doneBytes = doneList.reduce((a, b) => a + b.size, 0);
    const failedList = state.queue.filter((q) => q.status === 'error');
    const failedCount = failedList.length;
    const failedBytes = failedList.reduce((a, b) => a + b.size, 0);
    const remainingBytes = state.queue.filter((q) => q.status !== 'done').reduce((a, b) => a + b.size * (1 - b.progress / 100), 0);
    const etaSeconds = liveSpeed > 0.01 ? remainingBytes / (liveSpeed * 1024 * 1024) : null;
    const queueActive = state.queue.filter((q) => q.status !== 'done');
    const doneItems = state.queue.filter((q) => q.status === 'done');
    const backups = state.queue.filter((q) => q.direction === 'backup' && q.status !== 'done');
    const total = backups.reduce((a, b) => a + b.size, 0);
    const done = backups.reduce((a, b) => a + (b.size * b.progress) / 100, 0);
    return {
      cloudSize,
      cloudCount: state.cloud.length,
      byCat,
      deviceByCat,
      pendingFiles,
      pendingSize,
      eligibleCount,
      activeUploads,
      queueActive,
      doneItems,
      batchPct: total > 0 ? (done / total) * 100 : 0,
      batchActive: backups.length > 0,
      liveSpeed,
      etaSeconds,
      foundCount: selectedCount + state.ignored.count,
      foundBytes: selectedBytes + state.ignored.bytes,
      selectedCount,
      selectedBytes,
      doneFiles,
      doneBytes,
      failedCount,
      failedBytes,
      ignoredCount: state.ignored.count,
      ignoredBytes: state.ignored.bytes,
      filesPct: selectedCount > 0 ? (doneFiles / selectedCount) * 100 : 0,
      bytesPct: selectedBytes > 0 ? (doneBytes / selectedBytes) * 100 : 0,
      currentFile: activeUploads[0]?.name ?? null,
    };
  }, [state.cloud, state.sources, state.queue, state.deletedIds]);
}