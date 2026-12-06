import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, AppState, FlatList, Platform, Pressable, Text, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useApp, useTheme } from '../state/AppContext';
import { CATEGORIES, CATEGORY_ORDER, formatBytes } from '../lib/format';
import type { Category, SourceFile } from '../lib/types';
import { AppHeader, Card, Chip, EmptyState, GhostButton, IconBtn, PrimaryButton, Screen, SectionTitle } from '../components/ui';
import {
  deviceScanSupported,
  getDeviceRootInfo,
  hasAllFilesAccess,
  getLastDeviceScan,
  openAllFilesAccessSettings,
  pickDeviceRoot,
  scanDeviceRoot,
  type DeviceScanResult,
} from '../lib/deviceFiles';
import { ensureMediaPermission, getCachedMediaFiles, mediaPermissionGranted, scanMediaLibrary } from '../lib/mediaScan';

type Tab = 'storage' | 'gallery';
type ViewMode = 'files' | 'folders';

const CAT_FILTERS: { key: Category | 'all'; label: string; icon: string; color: string }[] = [
  { key: 'all', label: 'সব', icon: 'apps', color: '#3390EC' },
  ...CATEGORY_ORDER.map((cat) => ({ key: cat, label: CATEGORIES[cat].label, icon: CATEGORIES[cat].icon, color: CATEGORIES[cat].color })),
];

export default function DeviceFilesScreen({ navigation, route }: any) {
  const c = useTheme();
  const { state, dispatch } = useApp();
  const initialMode: 'auto' | 'full' | 'saf' | undefined = route?.params?.mode;

  const [tab, setTab] = useState<Tab>(initialMode ? 'storage' : route?.params?.tab === 'gallery' ? 'gallery' : 'storage');
  const [view, setView] = useState<ViewMode>('files');
  const [result, setResult] = useState<DeviceScanResult | null>(getLastDeviceScan());
  const [media, setMedia] = useState<SourceFile[]>(getCachedMediaFiles());
  const [busy, setBusy] = useState(false);
  const [busyText, setBusyText] = useState('');
  const [fullAccess, setFullAccess] = useState(false);
  const [safRoot, setSafRoot] = useState<{ uri: string; name: string } | null>(null);
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<Category | 'all'>('all');
  const [folder, setFolder] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const refreshAccess = useCallback(async () => {
    if (!deviceScanSupported()) return;
    const [full, root] = await Promise.all([hasAllFilesAccess(), getDeviceRootInfo()]);
    setFullAccess(full);
    setSafRoot(root);
  }, []);

  const toast = (text: string, kind: 'success' | 'info' | 'error' = 'info') => dispatch({ type: 'TOAST', text, kind, ttl: 3.5 });

  const runScan = useCallback(
    async (mode: 'auto' | 'full' | 'saf' = 'auto') => {
      if (!deviceScanSupported()) {
        toast('ওয়েবে পুরো স্টোরেজ স্ক্যান নেই — ফাইল পিকার ব্যবহার করুন');
        return;
      }
      setBusy(true);
      setBusyText('ফোল্ডার ও ফাইল স্ক্যান হচ্ছে…');
      try {
        const r = await scanDeviceRoot({ mode });
        setResult(r);
        setView('files');
        setFolder(null);
        if (r.files.length) toast(`${r.files.length}টি ফাইল ও ${r.folders.length}টি ফোল্ডার পাওয়া গেছে`, 'success');
        else toast(r.permissions[0]?.note || 'কোনো ফাইল পাওয়া যায়নি');
      } catch (e: any) {
        toast(e?.message || 'স্ক্যান ব্যর্থ হয়েছে');
      } finally {
        setBusy(false);
        setBusyText('');
        void refreshAccess();
      }
    },
    [dispatch, refreshAccess],
  );

  const runGallery = useCallback(async () => {
    setBusy(true);
    setBusyText('গ্যালারি অনুমতি ও মিডিয়া পড়া হচ্ছে…');
    try {
      const ok = await ensureMediaPermission();
      if (!ok) {
        toast('গ্যালারি অনুমতি দেওয়া হয়নি — সেটিংস থেকে ছবি/ভিডিও/অডিও অনুমতি দিন');
        return;
      }
      await scanMediaLibrary((n, note) => setBusyText(note));
      const files = getCachedMediaFiles();
      setMedia(files);
      if (files.length) toast(`${files.length}টি ছবি/ভিডিও/অডিও পাওয়া গেছে`, 'success');
      else toast('গ্যালারিতে কোনো মিডিয়া পাওয়া যায়নি');
    } catch (e: any) {
      toast(e?.message || 'গ্যালারি স্ক্যান ব্যর্থ');
    } finally {
      setBusy(false);
      setBusyText('');
    }
  }, [dispatch]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [full, root] = await Promise.all([deviceScanSupported() ? hasAllFilesAccess() : Promise.resolve(false), deviceScanSupported() ? getDeviceRootInfo() : Promise.resolve(null)]);
      if (!alive) return;
      setFullAccess(full);
      setSafRoot(root);
      if (initialMode) void runScan(initialMode);
      else if (tab === 'gallery') {
        const granted = await mediaPermissionGranted();
        if (alive && granted) void runGallery();
      } else if (!getLastDeviceScan() && (full || root)) void runScan(full ? 'full' : 'auto');
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void refreshAccess();
    });
    return () => sub.remove();
  }, [refreshAccess]);

  const pickRoot = async () => {
    const r = await pickDeviceRoot();
    if (r.ok) {
      setSafRoot({ uri: r.uri!, name: r.name! });
      toast(`ফোল্ডার অ্যাক্সেস দেওয়া হয়েছে: ${r.name}`, 'success');
      void runScan('saf');
    } else if (r.error) toast(r.error);
  };

  const grantAll = async () => {
    const ok = await openAllFilesAccessSettings();
    if (!ok) toast('সেটিংস খোলা যায়নি — Settings → Apps → TeleCove → All files access দিন');
    else toast('সেটিংসে "Allow access to manage all files" চালু করে ফিরে আসুন', 'info');
  };

  const mediaQueued = useMemo(() => new Set(state.queue.filter((q) => q.direction === 'backup').map((q) => q.sourceId)), [state.queue]);
  const mediaCloud = useMemo(() => new Set(state.cloud.map((f) => f.sourceId)), [state.cloud]);

  const baseFiles = tab === 'gallery' ? media : result?.files ?? [];
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = baseFiles;
    if (cat !== 'all') list = list.filter((f) => f.category === cat);
    if (tab === 'storage' && folder) list = list.filter((f) => f.path === folder || (f.path || '').startsWith(folder + '/'));
    if (q) list = list.filter((f) => f.name.toLowerCase().includes(q) || (f.path || '').toLowerCase().includes(q));
    return list;
  }, [baseFiles, cat, folder, query, tab]);

  const folders = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = result?.folders ?? [];
    return q ? list.filter((f) => f.name.toLowerCase().includes(q)) : list;
  }, [result, query]);

  const counts = useMemo(() => {
    const byCat = {} as Record<Category | 'all', number>;
    byCat.all = baseFiles.length;
    CATEGORY_ORDER.forEach((k) => (byCat[k] = 0));
    for (const f of baseFiles) byCat[f.category] += 1;
    return byCat;
  }, [baseFiles]);

  const register = async (list: SourceFile[]) => {
    const fresh = list.filter((f) => !mediaQueued.has(f.id) && !mediaCloud.has(f.id));
    if (!fresh.length) {
      toast('সব ফাইল ইতিমধ্যে কিউতে বা ক্লাউডে আছে');
      return;
    }
    // Android AsyncStorage-এ এক রেকর্ড খুব বড় হলে পড়া যায় না — তাই একবারে
    // সীমিত সংখ্যক ফাইল কিউতে দিই; বাকিগুলো ফিল্টার/সার্চ করে পরে দেওয়া যাবে।
    const MAX_PER_ADD = 2500;
    const batch = fresh.slice(0, MAX_PER_ADD);
    const CHUNK = 250;
    for (let i = 0; i < batch.length; i += CHUNK) {
      dispatch({ type: 'REGISTER_FILES', files: batch.slice(i, i + CHUNK), mode: 'manual' });
      await new Promise((r) => setTimeout(r, 0));
    }
    if (fresh.length > MAX_PER_ADD) {
      toast(`প্রথম ${MAX_PER_ADD}টি ব্যাকআপে যোগ হয়েছে — বাকিগুলো ফিল্টার/সার্চ করে আবার যোগ করুন`, 'info');
    }
    setSelected(new Set());
  };

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedFiles = useMemo(() => filtered.filter((f) => selected.has(f.id)), [filtered, selected]);

  const storageSummary = useMemo(() => {
    if (!result) return null;
    const total = result.files.reduce((a, f) => a + f.size, 0);
    return { total };
  }, [result]);

  const header = (
    <View>
      {!deviceScanSupported() && (
        <Card style={{ marginBottom: 12 }}>
          <Text style={{ color: c.text, fontSize: 13.5, fontWeight: '700' }}>ওয়েবে ডিভাইস স্টোরেজ স্ক্যান নেই</Text>
          <Text style={{ color: c.sub, fontSize: 11.5, marginTop: 4, lineHeight: 17 }}>ফাইল পিকার বা ফোল্ডার ওয়াচ ব্যবহার করুন। Android APK-তে পুরো ফোন, হাইড ফাইল ও সব ফোল্ডার দেখা যাবে।</Text>
        </Card>
      )}

      {deviceScanSupported() && (
        <Card style={{ marginBottom: 12 }}>
          <Text style={{ color: c.text, fontSize: 14.5, fontWeight: '800' }}>ফোনের স্টোরেজ অ্যাক্সেস</Text>
          <Text style={{ color: c.sub, fontSize: 11.5, marginTop: 2, lineHeight: 17 }}>
            সব ফোল্ডার, ডট-হাইড ফাইল ও সব ধরনের ফাইল দেখতে "সব ফাইল অ্যাক্সেস" দিন। চাইলে শুধু একটি ফোল্ডারও বাছাই করতে পারেন (SAF)।
          </Text>

          <View style={{ marginTop: 10, gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.card2, borderRadius: 12, padding: 10 }}>
              <Ionicons name={fullAccess ? 'checkmark-circle' : 'lock-closed'} size={17} color={fullAccess ? c.success : c.warning} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontSize: 12.5, fontWeight: '600' }}>সব ফাইল অ্যাক্সেস</Text>
                <Text style={{ color: c.sub, fontSize: 10.5 }}>{fullAccess ? 'চালু — পুরো internal storage পড়া যাবে' : 'বন্ধ — হাইড/সিস্টেম ফোল্ডার দেখা যাবে না'}</Text>
              </View>
              {fullAccess ? (
                <Chip label="চালু" color={c.success} icon="checkmark" />
              ) : (
                <GhostButton small label="অনুমতি দিন" icon="open-outline" onPress={() => void grantAll()} />
              )}
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.card2, borderRadius: 12, padding: 10 }}>
              <Ionicons name="folder-open" size={17} color={safRoot ? c.success : c.sub} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontSize: 12.5, fontWeight: '600' }}>একটি ফোল্ডার বাছাই (SAF)</Text>
                <Text style={{ color: c.sub, fontSize: 10.5 }} numberOfLines={1}>{safRoot ? safRoot.name : 'কোনো ফোল্ডার বাছাই করা হয়নি'}</Text>
              </View>
              <GhostButton small label={safRoot ? 'বদলান' : 'বাছাই'} icon="folder-open-outline" onPress={() => void pickRoot()} />
            </View>
          </View>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <PrimaryButton
              small
              label={busy ? 'স্ক্যান হচ্ছে…' : fullAccess ? 'পুরো ফোন স্ক্যান' : 'ডিভাইস স্ক্যান'}
              icon="scan"
              disabled={busy}
              onPress={() => void runScan(fullAccess ? 'full' : safRoot ? 'saf' : 'full')}
              style={{ flex: 1 }}
            />
            {busy && <ActivityIndicator color={c.accent} style={{ alignSelf: 'center' }} />}
          </View>
          {!fullAccess && !safRoot && (
            <Text style={{ color: c.warning, fontSize: 10.5, marginTop: 8, lineHeight: 15 }}>
              প্রথমে "অনুমতি দিন" চেপে All files access চালু করুন, অথবা যেকোনো একটি ফোল্ডার বাছাই করুন।
            </Text>
          )}
        </Card>
      )}

      {/* ট্যাব */}
      <View style={{ flexDirection: 'row', backgroundColor: c.card2, borderRadius: 14, padding: 4, marginBottom: 12 }}>
        {[
          { k: 'storage' as Tab, label: 'ডিভাইস স্টোরেজ', icon: 'phone-portrait-outline' },
          { k: 'gallery' as Tab, label: 'গ্যালারি', icon: 'images-outline' },
        ].map((t) => {
          const active = tab === t.k;
          return (
            <Pressable
              key={t.k}
              onPress={() => {
                setTab(t.k);
                setQuery('');
                setCat('all');
                setFolder(null);
              }}
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 9, borderRadius: 11, backgroundColor: active ? c.accent : 'transparent' }}
            >
              <Ionicons name={t.icon as any} size={15} color={active ? '#fff' : c.sub} />
              <Text style={{ color: active ? '#fff' : c.sub, fontSize: 12.5, fontWeight: '700' }}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* সারসংক্ষেপ */}
      {tab === 'storage' && result && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
          {[
            { l: 'ফাইল', v: String(result.files.length) },
            { l: 'ফোল্ডার', v: String(result.folders.length) },
            { l: 'হাইড ফাইল', v: String(result.hiddenCount) },
            { l: 'সাইজ', v: storageSummary ? formatBytes(storageSummary.total) : '—' },
          ].map((s) => (
            <View key={s.l} style={{ flexGrow: 1, minWidth: '22%', backgroundColor: c.card, borderWidth: 1, borderColor: c.border, borderRadius: 12, padding: 10 }}>
              <Text style={{ color: c.sub, fontSize: 10.5, fontWeight: '700' }}>{s.l}</Text>
              <Text style={{ color: c.text, fontSize: 14, fontWeight: '800', marginTop: 2 }}>{s.v}</Text>
            </View>
          ))}
        </View>
      )}

      {tab === 'gallery' && (
        <Card style={{ marginBottom: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Ionicons name="images" size={18} color={c.accent} />
            <Text style={{ color: c.text, fontSize: 13, fontWeight: '700', flex: 1 }}>গ্যালারির ছবি, ভিডিও ও অডিও</Text>
            <GhostButton small label={media.length ? 'আবার স্ক্যান' : 'অনুমতি ও স্ক্যান'} icon="scan" onPress={() => void runGallery()} disabled={busy} />
          </View>
          <Text style={{ color: c.sub, fontSize: 10.5, marginTop: 6, lineHeight: 15 }}>
            MediaStore থেকে সব মিডিয়া পেজ করে পড়া হয় (৩০০ সীমা নেই)। অনুমতি না দিলে গ্যালারি দেখা যাবে না।
          </Text>
        </Card>
      )}

      {/* অনুসন্ধান */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.inputBg, borderRadius: 14, borderWidth: 1, borderColor: c.border, paddingHorizontal: 14, height: 48, marginBottom: 10 }}>
        <Ionicons name="search" size={18} color={c.sub} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={tab === 'storage' ? 'ফাইল বা ফোল্ডার খুঁজুন…' : 'মিডিয়া খুঁজুন…'}
          placeholderTextColor={c.sub + '90'}
          returnKeyType="search"
          style={{ flex: 1, color: c.text, fontSize: 14.5, height: '100%', outlineStyle: 'none' } as any}
        />
        {query.length > 0 && <IconBtn name="close-circle" size={18} color={c.sub} onPress={() => setQuery('')} style={{ width: 28, height: 28 }} />}
      </View>

      {/* ক্যাটাগরি ফিল্টার */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        {CAT_FILTERS.map((f) => {
          const active = cat === f.key;
          const n = counts[f.key] ?? 0;
          if (f.key !== 'all' && n === 0 && baseFiles.length > 0) return null;
          return (
            <Pressable
              key={f.key}
              onPress={() => setCat(active ? 'all' : f.key)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: active ? f.color : c.card, borderWidth: 1, borderColor: active ? f.color : c.border, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 }}
            >
              <Ionicons name={f.icon as any} size={12} color={active ? '#fff' : f.color} />
              <Text style={{ color: active ? '#fff' : c.sub, fontSize: 11.5, fontWeight: '700' }}>{f.label}{n ? ` ${n}` : ''}</Text>
            </Pressable>
          );
        })}
      </View>

      {tab === 'storage' && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <View style={{ flexDirection: 'row', backgroundColor: c.card2, borderRadius: 11, padding: 3 }}>
            <Pressable onPress={() => setView('files')} style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: view === 'files' ? c.accent : 'transparent' }}>
              <Text style={{ color: view === 'files' ? '#fff' : c.sub, fontSize: 11.5, fontWeight: '700' }}>ফাইল</Text>
            </Pressable>
            <Pressable onPress={() => setView('folders')} style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: view === 'folders' ? c.accent : 'transparent' }}>
              <Text style={{ color: view === 'folders' ? '#fff' : c.sub, fontSize: 11.5, fontWeight: '700' }}>ফোল্ডার</Text>
            </Pressable>
          </View>
          {folder && (
            <Pressable onPress={() => setFolder(null)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: c.accent + '18', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5 }}>
              <Ionicons name="close" size={12} color={c.accent} />
              <Text style={{ color: c.accent, fontSize: 10.5, fontWeight: '700' }} numberOfLines={1}>{folder}</Text>
            </Pressable>
          )}
          <View style={{ flex: 1 }} />
          <Text style={{ color: c.sub, fontSize: 10.5 }}>{filtered.length}টি</Text>
        </View>
      )}

      {selected.size > 0 && (
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
          <PrimaryButton small label={`নির্বাচিত ${selected.size}টি ব্যাকআপ`} icon="cloud-upload" onPress={() => void register(selectedFiles)} style={{ flex: 1 }} />
          <GhostButton small label="বাতিল" onPress={() => setSelected(new Set())} />
        </View>
      )}

      {!busy && filtered.length > 0 && selected.size === 0 && (
        <GhostButton small label={`দৃশ্যমান ${filtered.length}টি ফাইল ব্যাকআপে যোগ করুন`} icon="add-circle-outline" onPress={() => void register(filtered)} style={{ marginBottom: 10 }} />
      )}

      {busy && (
        <Card style={{ marginBottom: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <ActivityIndicator color={c.accent} />
            <Text style={{ color: c.text, fontSize: 12.5, flex: 1 }}>{busyText || 'কাজ চলছে…'}</Text>
          </View>
        </Card>
      )}

      {tab === 'storage' && result && result.inaccessible.length > 0 && (
        <Card style={{ marginBottom: 10 }}>
          <Text style={{ color: c.text, fontSize: 12.5, fontWeight: '700' }}>প্রবেশ করা যায়নি ({result.inaccessible.length})</Text>
          {result.inaccessible.slice(0, 6).map((i) => (
            <Text key={i.path} style={{ color: c.sub, fontSize: 10.5, marginTop: 4 }} numberOfLines={1}>• {i.path} — {i.reason}</Text>
          ))}
          {result.inaccessible.length > 6 && <Text style={{ color: c.sub, fontSize: 10.5, marginTop: 4 }}>…আরও {result.inaccessible.length - 6}টি</Text>}
        </Card>
      )}
    </View>
  );

  const renderFile = ({ item }: { item: SourceFile }) => {
    const meta = CATEGORIES[item.category];
    const isSelected = selected.has(item.id);
    const done = mediaCloud.has(item.id);
    const queued = mediaQueued.has(item.id);
    const hidden = (item.name || '').startsWith('.') || (item.path || '').split('/').some((s) => s.startsWith('.'));
    return (
      <Pressable
        onPress={() => (done || queued ? undefined : toggle(item.id))}
        style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.border })}
      >
        <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: meta.color + '20', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={meta.icon as any} size={17} color={meta.color} />
        </View>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={{ color: c.text, fontSize: 12.5, fontWeight: '600', flexShrink: 1 }} numberOfLines={1}>{item.name}</Text>
            {hidden && <Chip label="হাইড" color={c.warning} />}
          </View>
          <Text style={{ color: c.sub, fontSize: 10, marginTop: 1, fontFamily: 'monospace' }} numberOfLines={1}>{item.path || meta.label}</Text>
          <Text style={{ color: c.sub, fontSize: 10, marginTop: 1 }}>{meta.label} • {formatBytes(item.size)}</Text>
        </View>
        {done ? (
          <Ionicons name="checkmark-done-circle" size={20} color={c.success} />
        ) : queued ? (
          <Chip label="কিউতে" color={c.accent} />
        ) : (
          <Ionicons name={isSelected ? 'checkbox' : 'square-outline'} size={22} color={isSelected ? c.accent : c.sub + '70'} />
        )}
      </Pressable>
    );
  };

  const renderFolder = ({ item }: { item: DeviceScanResult['folders'][number] }) => (
    <Pressable
      onPress={() => {
        setFolder(item.name === '(root)' ? '' : item.name);
        setView('files');
      }}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.border })}
    >
      <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: c.accent + '20', alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={item.name === '(root)' ? 'home' : 'folder'} size={17} color={c.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.text, fontSize: 12.5, fontWeight: '600' }} numberOfLines={1}>{item.name === '(root)' ? 'রুট ফাইল' : item.name}</Text>
        <Text style={{ color: c.sub, fontSize: 10.5, marginTop: 2 }}>{item.count}টি ফাইল • {formatBytes(item.size)}{item.hidden ? ` • ${item.hidden}টি হাইড` : ''}</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={c.sub} />
    </Pressable>
  );

  return (
    <Screen>
      <AppHeader
        title="ডিভাইস ফাইল"
        subtitle={result ? `${result.rootName} • ${result.files.length}টি ফাইল • ${result.hiddenCount}টি হাইড` : 'সব ফোল্ডার, হাইড ফাইল ও সব ধরনের ফাইল'}
        onBack={() => navigation.goBack()}
        right={<IconBtn name="refresh" onPress={() => void (tab === 'gallery' ? runGallery() : runScan(fullAccess ? 'full' : 'auto'))} />}
      />
      <FlatList
        data={tab === 'storage' && view === 'folders' ? folders : filtered}
        keyExtractor={(item: any) => (item.id ? item.id : item.name)}
        ListHeaderComponent={header}
        renderItem={tab === 'storage' && view === 'folders' ? (renderFolder as any) : (renderFile as any)}
        ListEmptyComponent={
          busy ? null : (
            <Card>
              <EmptyState
                icon={tab === 'gallery' ? 'images-outline' : 'phone-portrait-outline'}
                title={tab === 'gallery' ? 'গ্যালারি খালি' : 'কোনো ফাইল নেই'}
                sub={
                  tab === 'gallery'
                    ? 'উপরের বাটন চেপে ছবি/ভিডিও/অডিও অনুমতি দিন ও স্ক্যান করুন'
                    : deviceScanSupported()
                      ? 'উপরের "সব ফাইল অ্যাক্সেস" দিন বা ফোল্ডার বাছাই করে স্ক্যান করুন'
                      : 'Android APK-তে পুরো ফোন স্ক্যান করা যাবে'
                }
              />
            </Card>
          )
        }
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 36 }}
        initialNumToRender={30}
        windowSize={9}
        removeClippedSubviews={Platform.OS === 'android'}
        keyboardShouldPersistTaps="handled"
      />
    </Screen>
  );
}
