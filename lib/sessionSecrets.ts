import type { Session } from './types';
import { deleteSecret, getSecret, setSecret } from './secureStore';

// Session-এর ভেতরের গোপনীয় অংশগুলো (বট টোকেন, api_hash, MTProto session)
// মূল AppState JSON থেকে আলাদা রেখে SecureStore-এ সংরক্ষণ করা হয়।
// sessionId হলো proxy session-এর bearer handle — এটাও গোপন।
const FIELDS = ['botToken', 'apiHash', 'sessionString', 'sessionId'] as const;
type SecretField = (typeof FIELDS)[number];

export const sessionSecretsKey = (s: Session): string => `telecove:session:${s.userId || s.username || 'default'}`;

export async function loadSessionSecrets(session: Session | null | undefined): Promise<Partial<Session>> {
  if (!session) return {};
  const key = sessionSecretsKey(session);
  let stored: Partial<Record<SecretField, string>> = {};
  try {
    const raw = await getSecret(key);
    if (raw) stored = JSON.parse(raw);
  } catch {
    stored = {};
  }
  const out: Partial<Record<SecretField, string>> = {};
  let migrated = false;
  for (const f of FIELDS) {
    const inline = (session as any)[f];
    if (typeof inline === 'string' && inline) {
      out[f] = inline;
      if (!stored[f]) {
        stored[f] = inline;
        migrated = true;
      }
    } else if (stored[f]) {
      out[f] = stored[f];
    }
  }
  // পুরনো ভার্সনে সিক্রেট AppState JSON-এ ছিল — একবার SecureStore-এ কপি করি
  if (migrated) {
    try {
      await setSecret(key, JSON.stringify(stored));
    } catch {
      // মাইগ্রেশন ব্যর্থ হলেও সেশন চলবে
    }
  }
  return out;
}

export async function saveSessionSecrets(session: Session): Promise<void> {
  const key = sessionSecretsKey(session);
  const data: Partial<Record<SecretField, string>> = {};
  for (const f of FIELDS) {
    const v = (session as any)[f];
    if (typeof v === 'string' && v) data[f] = v;
  }
  if (Object.keys(data).length) await setSecret(key, JSON.stringify(data));
  else await deleteSecret(key);
}

export async function clearSessionSecrets(session: Session): Promise<void> {
  await deleteSecret(sessionSecretsKey(session));
}

export function withoutSessionSecrets(session: Session): Session {
  const copy: Session = { ...session };
  for (const f of FIELDS) delete (copy as any)[f];
  return copy;
}
