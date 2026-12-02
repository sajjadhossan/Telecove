import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import type { AppState, CloudFile, SourceFile } from './types';

// ─── ড্রাইভ ইনডেক্স ব্যাকআপ (আসল JSON এক্সপোর্ট/ইমপোর্ট) ───
// টেলিগ্রামের ফাইলগুলো চ্যাটে থাকে; এই ইনডেক্স শুধু লোকাল তালিকা।
// এক্সপোর্ট করা JSON অন্য ডিভাইস/ব্রাউজারে ইমপোর্ট করলে পুরো ড্রাইভ ফিরে আসে।

export interface IndexPayload {
  app: 'telecove' | 'teledrive';
  version: 2;
  exportedAt: number;
  cloud: CloudFile[];
  sources: SourceFile[];
  deletedIds: string[];
}

export function buildIndex(state: AppState): IndexPayload {
  return {
    app: 'telecove',
    version: 2,
    exportedAt: Date.now(),
    cloud: state.cloud,
    sources: state.sources,
    deletedIds: state.deletedIds,
  };
}

export async function exportIndex(state: AppState): Promise<void> {
  const json = JSON.stringify(buildIndex(state), null, 2);
  const name = `telecove-index-${new Date().toISOString().slice(0, 10)}.json`;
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

export async function pickIndex(): Promise<IndexPayload | null> {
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
  if ((p?.app !== 'telecove' && p?.app !== 'teledrive') || !Array.isArray(p.cloud)) {
    throw new Error('এটি টেলিকোভ ইনডেক্স ফাইল নয়');
  }
  return p as IndexPayload;
}