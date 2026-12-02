// ─── ব্যাকআপ ignore ফিল্টার ───
// প্যাটার্ন নিয়ম: “.ext” = এক্সটেনশন বাদ; “নাম” = ফোল্ডার/পাথ সেগমেন্ট বাদ;
// “a/b” = পাথের অংশ বাদ। ওয়াচ-স্ক্যান ও পিক রেজিস্ট্রেশন উভয়ে প্রয়োগ হয়।

export function isIgnored(name: string, path: string | undefined, ignore: string[]): boolean {
  const n = name.toLowerCase();
  const full = (path || '').toLowerCase();
  const segs = full.split('/');
  for (const raw of ignore || []) {
    const p = raw.trim().toLowerCase();
    if (!p) continue;
    if (p.startsWith('.')) {
      if (n.endsWith(p)) return true;
    } else if (p.includes('/')) {
      if (full.includes(p)) return true;
    } else if (segs.includes(p) || n === p || n.endsWith('.' + p)) {
      return true;
    }
  }
  return false;
}