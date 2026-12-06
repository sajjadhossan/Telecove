import type { ScanPermission, SourceFile } from './types';

// ওয়েবে ব্রাউজারের নিরাপত্তা মডেলে গ্যালারি স্ক্যান নেই — ফাইল পিকার/ফোল্ডার ওয়াচই আসল পথ
export function mediaScanSupported(): boolean {
  return false;
}

export async function ensureMediaPermission(): Promise<boolean> {
  return false;
}

export async function mediaPermissionGranted(): Promise<boolean> {
  return false;
}

export function getCachedMediaFiles(): SourceFile[] {
  return [];
}

export async function scanMediaLibrary(_onProgress?: (scanned: number, note: string) => void): Promise<{ files: SourceFile[]; permissions: ScanPermission[] }> {
  return { files: [], permissions: [{ label: 'গ্যালারি', granted: false, note: 'ওয়েবে অসমর্থিত — নেটিভ বিল্ডে সমর্থিত' }] };
}
