import type { CloudFile } from './types';

// একই নাম+সাইজের একাধিক এন্ট্রি = ডুপ্লিকেট গ্রুপ; গ্রুপের সব সদস্যের আইডি ফেরত
export function duplicateIds(cloud: CloudFile[]): Set<string> {
  const groups = new Map<string, string[]>();
  for (const f of cloud) {
    const k = `${f.name.toLowerCase()}|${f.size}`;
    const arr = groups.get(k) || [];
    arr.push(f.id);
    groups.set(k, arr);
  }
  const out = new Set<string>();
  for (const ids of groups.values()) if (ids.length > 1) ids.forEach((id) => out.add(id));
  return out;
}