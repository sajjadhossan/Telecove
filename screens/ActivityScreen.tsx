import React, { useMemo, useState } from 'react';
import { Pressable, RefreshControl, SectionList, Text, View } from 'react-native';
import type { ActivityEntry } from '../lib/types';
import { useApp, useTheme } from '../state/AppContext';
import { dayLabel } from '../lib/format';
import { AppHeader, ConfirmModal, EmptyState, IconBtn, Screen } from '../components/ui';
import { ActivityRow } from '../components/ActivityRow';
import { exportLog, pickLog } from '../lib/logBackup';

type FilterKey = 'all' | 'backup' | 'restore' | 'delete' | 'system' | 'error';
const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'সব' },
  { key: 'backup', label: 'ব্যাকআপ' },
  { key: 'restore', label: 'রিস্টোর' },
  { key: 'delete', label: 'ডিলিট' },
  { key: 'system', label: 'সিস্টেম' },
  { key: 'error', label: 'ত্রুটি' },
];

function matches(e: ActivityEntry, f: FilterKey): boolean {
  if (f === 'all') return true;
  if (f === 'system') return e.type === 'system' || e.type === 'scan';
  return e.type === f;
}

export default function ActivityScreen() {
  const c = useTheme();
  const { state, dispatch } = useApp();
  const [filter, setFilter] = useState<FilterKey>('all');
  const [range, setRange] = useState<'today' | '7d' | 'all'>('all');
  const [confirmClear, setConfirmClear] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const doExportLog = async () => {
    try {
      await exportLog(state.activity);
      dispatch({ type: 'TOAST', text: 'অ্যাক্টিভিটি লগ JSON সেভ/শেয়ার হয়েছে', kind: 'success' });
    } catch (e: any) {
      dispatch({ type: 'TOAST', text: `লগ এক্সপোর্ট ব্যর্থ: ${e?.message || 'অজানা ত্রুটি'}`, kind: 'error' });
    }
  };

  const doImportLog = async () => {
    try {
      const entries = await pickLog();
      if (!entries) return;
      dispatch({ type: 'IMPORT_LOG', entries });
    } catch (e: any) {
      dispatch({ type: 'TOAST', text: `লগ ইমপোর্ট ব্যর্থ: ${e?.message || 'ফাইল পড়া যায়নি'}`, kind: 'error', ttl: 4 });
    }
  };

  // টাইপ-ফিল্টার + তারিখ-রেঞ্জ ফিল্টার একসাথে
  const filtered = useMemo(() => {
    const now = Date.now();
    const startToday = new Date();
    startToday.setHours(0, 0, 0, 0);
    return state.activity.filter(
      (e) =>
        matches(e, filter) &&
        (range === 'all' || (range === 'today' ? e.at >= startToday.getTime() : e.at >= now - 7 * 86400000)),
    );
  }, [state.activity, filter, range]);

  const sections = useMemo(() => {
    const out: { title: string; data: ActivityEntry[] }[] = [];
    for (const e of filtered) {
      const label = dayLabel(e.at);
      const last = out[out.length - 1];
      if (last && last.title === label) last.data.push(e);
      else out.push({ title: label, data: [e] });
    }
    return out;
  }, [filtered]);

  const sync = () => {
    setRefreshing(true);
    setTimeout(() => {
      setRefreshing(false);
      dispatch({ type: 'TOAST', text: 'লগ আপ টু ডেট', kind: 'success' });
    }, 700);
  };

  return (
    <Screen>
      <AppHeader
        title="অ্যাক্টিভিটি"
        subtitle={`${filtered.length}টি ঘটনা রেকর্ড করা হয়েছে`}
        right={
          <View style={{ flexDirection: 'row', gap: 2 }}>
            <IconBtn name="download-outline" color={c.success} label="log-export" onPress={() => void doExportLog()} />
            <IconBtn name="push-outline" color={c.accent} label="log-import" onPress={() => void doImportLog()} />
            {state.activity.length > 0 && <IconBtn name="trash-outline" color={c.danger} onPress={() => setConfirmClear(true)} />}
          </View>
        }
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 10 }}>
        {FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <Pressable key={f.key} onPress={() => setFilter(f.key)} style={{ backgroundColor: active ? c.accent : c.card, borderWidth: 1, borderColor: active ? c.accent : c.border, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 }}>
              <Text style={{ color: active ? '#fff' : c.sub, fontSize: 12.5, fontWeight: '700' }}>{f.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 10 }}>
        {([{ k: 'today', l: 'আজ' }, { k: '7d', l: 'গত ৭ দিন' }, { k: 'all', l: 'সব' }] as { k: 'today' | '7d' | 'all'; l: string }[]).map((r) => {
          const active = range === r.k;
          return (
            <Pressable key={r.k} onPress={() => setRange(r.k)} style={{ backgroundColor: active ? c.success : c.card, borderWidth: 1, borderColor: active ? c.success : c.border, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
              <Text style={{ color: active ? '#fff' : c.sub, fontSize: 11.5, fontWeight: '700' }}>{r.l}</Text>
            </Pressable>
          );
        })}
      </View>
      <SectionList
        sections={sections}
        keyExtractor={(e) => e.id}
        renderItem={({ item }) => <ActivityRow entry={item} />}
        renderSectionHeader={({ section }) => (
          <Text style={{ color: c.sub, fontSize: 12, fontWeight: '800', backgroundColor: c.bg, paddingVertical: 8, letterSpacing: 0.4 }}>{section.title}</Text>
        )}
        ListEmptyComponent={
          <EmptyState
            icon="pulse"
            title={filter === 'all' ? 'এখনো কোনো অ্যাক্টিভিটি নেই' : 'এই ফিল্টারে কিছু নেই'}
            sub="ব্যাকআপ, রিস্টোর, ডিলিট — সব ঘটনার হিসাব এখানে থাকবে"
          />
        }
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 36 }}
        showsVerticalScrollIndicator={false}
        stickySectionHeadersEnabled={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={sync} tintColor={c.accent} colors={[c.accent]} />}
      />
      <ConfirmModal
        visible={confirmClear}
        title="লগ মুছে ফেলবেন?"
        message="সব অ্যাক্টিভিটি রেকর্ড মুছে যাবে। ক্লাউডের ফাইল বা ব্যাকআপে কোনো প্রভাব পড়বে না।"
        confirmLabel="মুছে ফেলুন"
        danger
        onConfirm={() => { dispatch({ type: 'CLEAR_ACTIVITY' }); setConfirmClear(false); }}
        onCancel={() => setConfirmClear(false)}
      />
    </Screen>
  );
}
