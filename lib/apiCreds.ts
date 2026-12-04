import { deleteSecret, getSecret, setSecret } from './secureStore';

// ─── একবার ক্যাপচার করা API আইডি/হ্যাশ (my.telegram.org) ───
// api_hash অত্যন্ত গোপনীয় — নেটিভে SecureStore-এ এনক্রিপ্টেড থাকে।
const KEY = 'telecove:apicreds';

export interface ApiCreds {
  apiId: number;
  apiHash: string;
}

export async function getApiCreds(): Promise<ApiCreds | null> {
  try {
    const raw = await getSecret(KEY);
    if (!raw) return null;
    const c = JSON.parse(raw);
    return c?.apiId && c?.apiHash ? c : null;
  } catch {
    return null;
  }
}

export async function setApiCreds(c: ApiCreds): Promise<void> {
  await setSecret(KEY, JSON.stringify(c));
}

export async function clearApiCreds(): Promise<void> {
  await deleteSecret(KEY);
}
