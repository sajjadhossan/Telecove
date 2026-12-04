// নেটিভে রিস্টোর = ডিভাইসে সেভ + শেয়ার শিট (ইউজার নিজে গন্তব্য/অ্যাপ বেছে নেন)
export function destSupported(): boolean {
  return false;
}

export async function pickDest(): Promise<string | null> {
  return null;
}

export async function getDestName(): Promise<string | null> {
  return null;
}

export interface SaveResult {
  status: 'written' | 'renamed' | 'skipped' | 'conflict' | 'needs-permission';
  name: string;
}

export async function getDestPermission(): Promise<'granted' | 'prompt' | 'denied' | 'none'> {
  return 'none';
}

export async function renewDest(): Promise<{ ok: boolean; name?: string; missing?: boolean }> {
  return { ok: false, missing: true };
}

export async function saveRestoredBlob(name: string, _blob: Blob, _policy: string): Promise<SaveResult> {
  return { status: 'written', name };
}
