import type { SourceFile } from './types';

// ওয়েবে ব্রাউজারের নিরাপত্তা মডেলে কন্টাক্ট অ্যাক্সেস নেই — নেটিভ বিল্ডে সমর্থিত
export function contactsSupported(): boolean {
  return false;
}

export async function contactsPermission(): Promise<boolean> {
  return false;
}

export async function backupContacts(): Promise<SourceFile | null> {
  return null;
}
