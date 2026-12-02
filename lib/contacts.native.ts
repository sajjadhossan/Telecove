import * as Contacts from 'expo-contacts';
import * as FileSystem from 'expo-file-system/legacy';
import type { SourceFile } from './types';
import { setHandle } from './fileSource';

// নেটিভে অনুমতিসাপেক্ষে কন্টাক্ট → .vcf ব্যাকআপ
export function contactsSupported(): boolean {
  return true;
}

export async function contactsPermission(): Promise<boolean> {
  const cur = await Contacts.getPermissionsAsync();
  if (cur.granted) return true;
  const req = await Contacts.requestPermissionsAsync();
  return req.granted;
}

export async function backupContacts(): Promise<SourceFile | null> {
  const ok = await contactsPermission();
  if (!ok) return null;
  const { data } = await Contacts.getContactsAsync({
    fields: [Contacts.Fields.Name, Contacts.Fields.PhoneNumbers, Contacts.Fields.Emails],
  });
  const vcf = data
    .map((ct) =>
      [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `FN:${ct.name || ''}`,
        ...(ct.phoneNumbers || []).map((p) => `TEL:${p.number}`),
        ...(ct.emails || []).map((e) => `EMAIL:${e.email}`),
        'END:VCARD',
      ].join('\n'),
    )
    .join('\n');
  const name = `contacts-${new Date().toISOString().slice(0, 10)}.vcf`;
  const uri = `${FileSystem.cacheDirectory}${name}`;
  await FileSystem.writeAsStringAsync(uri, vcf);
  const id = 'contacts-vcf';
  setHandle(id, { uri, mime: 'text/vcard' });
  return { id, name, category: 'contacts', size: vcf.length, createdAt: Date.now(), lastModified: Date.now(), source: 'pick', path: uri };
}
