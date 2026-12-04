// ─── রিস্টোর গন্তব্য (ওয়েব): ডিফল্ট ডাউনলোড অথবা File System Access API ফোল্ডার ───
// একই নামের ফাইল থাকলে নীতি: ask / overwrite / rename / skip

const IDB_NAME = 'telecove-restore';
const STORE = 'dirs';

function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(key: string, val: any): Promise<void> {
  const db = await idb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(val, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

async function idbGet(key: string): Promise<any> {
  const db = await idb();
  const val = await new Promise<any>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const rq = tx.objectStore(STORE).get(key);
    rq.onsuccess = () => resolve(rq.result);
    rq.onerror = () => reject(rq.error);
  });
  db.close();
  return val;
}

export function destSupported(): boolean {
  return typeof (window as any).showDirectoryPicker === 'function';
}

export async function pickDest(): Promise<string | null> {
  if (!destSupported()) return null;
  const handle = await (window as any).showDirectoryPicker({ mode: 'readwrite' });
  await idbSet('dir', handle);
  return handle.name as string;
}

export async function getDestName(): Promise<string | null> {
  try {
    const h = await idbGet('dir');
    return h ? (h.name as string) : null;
  } catch {
    return null;
  }
}

async function getDest(): Promise<any> {
  try {
    return await idbGet('dir');
  } catch {
    return null;
  }
}

function browserDownload(name: string, blob: Blob): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export interface SaveResult {
  status: 'written' | 'renamed' | 'skipped' | 'conflict' | 'needs-permission';
  name: string;
}

export async function getDestPermission(): Promise<'granted' | 'prompt' | 'denied' | 'none'> {
  const dest = await getDest();
  if (!dest) return 'none';
  try {
    return (await dest.queryPermission({ mode: 'readwrite' })) as 'granted' | 'prompt' | 'denied';
  } catch {
    return 'prompt';
  }
}

// ইউজার-জেসচার (বাটন) থেকে গন্তব্য ফোল্ডারের অনুমতি নবায়ন
export async function renewDest(): Promise<{ ok: boolean; name?: string; missing?: boolean }> {
  const dest = await getDest();
  if (!dest) return { ok: false, missing: true };
  try {
    const perm = await dest.requestPermission({ mode: 'readwrite' });
    if (perm !== 'granted') return { ok: false };
    return { ok: true, name: dest.name as string };
  } catch {
    return { ok: false };
  }
}

export async function saveRestoredBlob(name: string, blob: Blob, policy: string): Promise<SaveResult> {
  const dest = await getDest();
  if (!dest) {
    // ডিফল্ট: ব্রাউজার ডাউনলোড (ডুপ্লিকেট নাম ব্রাউজার নিজেই সামলায়)
    browserDownload(name, blob);
    return { status: 'written', name };
  }
  // রিলোডের পর অনুমতি না থাকলে চুপচাপ ব্যর্থ না হয়ে নবায়নের অপেক্ষা করি
  try {
    const perm = await dest.queryPermission({ mode: 'readwrite' });
    if (perm !== 'granted') return { status: 'needs-permission', name };
  } catch {
    return { status: 'needs-permission', name };
  }
  let exists = true;
  try {
    await dest.getFileHandle(name);
  } catch {
    exists = false;
  }
  let finalName = name;
  if (exists) {
    if (policy === 'skip') return { status: 'skipped', name };
    if (policy === 'ask') return { status: 'conflict', name };
    if (policy === 'rename') {
      const dot = name.lastIndexOf('.');
      const base = dot > 0 ? name.slice(0, dot) : name;
      const ext = dot > 0 ? name.slice(dot) : '';
      let i = 1;
      for (;;) {
        const cand = `${base} (${i})${ext}`;
        try {
          await dest.getFileHandle(cand);
          i += 1;
        } catch {
          finalName = cand;
          break;
        }
      }
    }
  }
  const fh = await dest.getFileHandle(finalName, { create: true });
  const w = await fh.createWritable();
  await w.write(blob);
  await w.close();
  return { status: exists && policy === 'rename' ? 'renamed' : 'written', name: finalName };
}
