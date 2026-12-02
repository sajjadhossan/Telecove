import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import type { ActivityEntry } from './types';

// ─── অ্যাক্টিভিটি লগ ব্যাকআপ (JSON এক্সপোর্ট/ইমপোর্ট) ───
// ইনডেক্স এক্সপোর্টের একই প্যাটার্ন: লগ ফাইলে সেভ, অন্য ডিভাইসে ইমপোর্ট করে মার্জ

export interface LogPayload {
  app: 'telecove';
  kind: 'activity-log';
  version: 1;
  exportedAt: number;
  activity: ActivityEntry[];
}

export async function exportLog(activity: ActivityEntry[]): Promise<void> {
  const payload: LogPayload = { app: 'telecove', kind: 'activity-log', version: 1, exportedAt: Date.now(), activity };
  const json = JSON.stringify(payload, null, 2);
  const name = `telecove-activity-${new Date().toISOString().slice(0, 10)}.json`;
  if (Platform.OS === 'web') {
    const blob = new Blob([json], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return;
  }
  const uri = `${FileSystem.cacheDirectory}${name}`;
  await FileSystem.writeAsStringAsync(uri, json);
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/json', UTI: 'public.json' });
}

export async function pickLog(): Promise<ActivityEntry[] | null> {
  const res = await DocumentPicker.getDocumentAsync({ multiple: false, type: 'application/json', copyToCacheDirectory: true });
  if (res.canceled || !res.assets?.length) return null;
  const a = res.assets[0];
  let text: string;
  if (Platform.OS === 'web') {
    const f = (a as any).file as Blob | undefined;
    text = f ? await f.text() : await (await fetch(a.uri)).text();
  } else {
    text = await FileSystem.readAsStringAsync(a.uri);
  }
  const p = JSON.parse(text);
  if (p?.app !== 'telecove' || p?.kind !== 'activity-log' || !Array.isArray(p.activity)) {
    throw new Error('এটি টেলিকোভ অ্যাক্টিভিটি লগ ফাইল নয়');
  }
  return (p.activity as ActivityEntry[]).filter((e) => e && typeof e.id === 'string' && typeof e.at === 'number' && typeof e.title === 'string');
}