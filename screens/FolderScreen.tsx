import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, RefreshControl, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { Category, CloudFile } from '../lib/types';
import { useApp, useTheme } from '../state/AppContext';
import { CATEGORIES, formatBytes } from '../lib/format';
import { previewUriFor } from '../lib/fileSource';
import { duplicateIds } from '../lib/duplicates';
import { AppHeader, ConfirmModal, EmptyState, GhostButton, IconBtn, Screen } from '../components/ui';
import { FileRow } from '../components/FileRow';

type SortKey = 'date' | 'name' | 'size';
const SORTS: { key: SortKey; label: string; icon: string }[] = [
  { key: 'date', label: 'তারিখ (নতুন আগে)', icon: 'time' },
  { key: 'name', label: 'নাম (A → Z)', icon: 'text' },
  { key: 'size', label: 'আকার (বড় আগে)', icon: 'resize' },
];

export default function FolderScreen({ navigation, route }: any) {
  const c = useTheme();
  const { state, dispatch } = useApp();
  const category: Category | 'all' = route.params?.category || 'all';
  const [sort, setSort] = useState<SortKey>('date');
  const [sortOpen, setSortOpen] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const [confirmDel, setConfirmDel] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [onlyDup, setOnlyDup] = useState(false);
  const dupSet = useMemo(() => duplicateIds(state.cloud), [state.cloud]);

  const files = useMemo(() => {
    const list = category === 'all' ? [...state.cloud] : state.cloud.filter((f) => f.category === category);
    if (sort === 'date') list.sort((a, b) => b.uploadedAt - a.uploadedAt);
    if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'size') list.sort((a, b) => b.size - a.size);
    return onlyDup ? list.filter((f) => dupSet.has(f.id)) : list;
  }, [state.cloud, category, sort, onlyDup, dupSet]);

  useEffect(() => {
    if (onlyDup && dupSet.size === 0) setOnlyDup(false);
  }, [onlyDup, dupSet]);

  const totalSize = files.reduce((a, b) => a + b.size, 0);
  const title = category === 'all' ? 'সব ফাইল' : CATEGORIES[category].label;

  useEffect(() => {
    setSel((s) => s.filter((id) => files.some((f) => f.id === id)));
  }, [files]);

  useEffect(() => {
    if (selecting && sel.length === 0 && files.length === 0) setSelecting(false);
  }, [selecting, sel, files]);

  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const exitSelect = () => { setSelecting(false); setSel([]); };

  const openFile = (f: CloudFile) => navigation.navigate('FileDetail', { fileId: f.id });

  const sync = () => {
    setRefreshing(true);
    setTimeout(() => {
      setRefreshing(false);
      dispatch({ type: 'TOAST', text: 'ক্লাউড সিঙ্ক সম্পন্ন', kind: 'success' });
    }, 800);
  };

  return (
    <Screen>
      {selecting ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12, gap: 4 }}>
          <IconBtn name="close" onPress={exitSelect} />
          <Text style={{ color: c.text, fontSize: 17, fontWeight: '800', flex: 1 }}>{sel.length}টি নির্বাচিত</Text>
          <Pressable onPress={() => setSel(sel.length === files.length ? [] : files.map((f) => f.id))} hitSlop={8} style={{ paddingHorizontal: 8 }}>
            <Text style={{ color: c.accent, fontSize: 13, fontWeight: '700' }}>{sel.length === files.length ? 'সব বাদ' : 'সব নিন'}</Text>
          </Pressable>
          <IconBtn name="download" color={c.success} label="bulk-restore" onPress={() => { if (sel.length) { dispatch({ type: 'RESTORE_FILES', cloudIds: sel }); exitSelect(); } }} />
          <IconBtn name="trash" color={c.danger} label="bulk-delete" onPress={() => sel.length && setConfirmDel(true)} />
        </View>
      ) : (
        <AppHeader title={title} subtitle={`${files.length}টি ফাইল • ${formatBytes(totalSize)}`} onBack={() => navigation.goBack()} right={<IconBtn name="swap-vertical" onPress={() => setSortOpen(true)} />} />
      )}

      {!selecting && dupSet.size > 0 && (
        <View style={{ flexDirection: 'row', paddingHorizontal: 16, paddingBottom: 8 }}>
          <Pressable
            onPress={() => setOnlyDup((v) => !v)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: onlyDup ? '#F5A623' : c.card, borderWidth: 1, borderColor: onlyDup ? '#F5A623' : c.border, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}
          >
            <Ionicons name="copy-outline" size={13} color={onlyDup ? '#fff' : '#F5A623'} />
            <Text style={{ color: onlyDup ? '#fff' : c.sub, fontSize: 12, fontWeight: '700' }}>ডুপ্লিকেট ({dupSet.size})</Text>
          </Pressable>
        </View>
      )}

      <FlatList
        data={files}
        keyExtractor={(f) => f.id}
        renderItem={({ item }) => (
          <FileRow
            name={item.name}
            category={item.category}
            size={item.size}
            at={item.uploadedAt}
            previewUri={item.category === 'photos' ? previewUriFor(item.sourceId) : undefined}
            thumbSourceId={item.sourceId}
            duplicate={dupSet.has(item.id)}
            selecting={selecting}
            selected={sel.includes(item.id)}
            onPress={() => (selecting ? toggle(item.id) : openFile(item))}
            onLongPress={() => { if (!selecting) { setSelecting(true); setSel([item.id]); } }}
          />
        )}
        ListEmptyComponent={
          <EmptyState icon="folder-open" title="এই ফোল্ডার খালি" sub="ফাইল ব্যাকআপ হলে এখানে দেখা যাবে">
            <GhostButton label="ব্যাকআপ স্ক্রিনে যান" icon="cloud-upload" small onPress={() => navigation.navigate('Main', { screen: 'Backup' })} style={{ marginTop: 14 }} />
          </EmptyState>
        }
        ListFooterComponent={
          files.length > 0 && !selecting ? (
            <Text style={{ color: c.sub, fontSize: 11.5, textAlign: 'center', marginTop: 16 }}>ফাইল চেপে ধরলে মাল্টি-সিলেক্ট চালু হয়</Text>
          ) : null
        }
        contentContainerStyle={{ paddingHorizontal: 10, paddingBottom: 36 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={sync} tintColor={c.accent} colors={[c.accent]} />}
      />

      {/* সর্ট মোডাল */}
      <Modal visible={sortOpen} transparent animationType="fade" onRequestClose={() => setSortOpen(false)}>
        <Pressable onPress={() => setSortOpen(false)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
          <Pressable onPress={(e) => e.stopPropagation()} style={{ backgroundColor: c.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, paddingBottom: 34, borderTopWidth: 1, borderColor: c.border }}>
            <Text style={{ color: c.text, fontSize: 16, fontWeight: '800', marginBottom: 12 }}>সাজানোর নিয়ম</Text>
            {SORTS.map((s) => (
              <Pressable key={s.key} onPress={() => { setSort(s.key); setSortOpen(false); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13 }}>
                <Ionicons name={s.icon as any} size={19} color={sort === s.key ? c.accent : c.sub} />
                <Text style={{ color: c.text, fontSize: 14.5, fontWeight: '600', flex: 1 }}>{s.label}</Text>
                {sort === s.key && <Ionicons name="checkmark-circle" size={20} color={c.accent} />}
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>

      <ConfirmModal
        visible={confirmDel}
        title={`${sel.length}টি ফাইল ডিলিট করবেন?`}
        message="ফাইলগুলো টেলিগ্রাম ক্লাউড থেকে মুছে যাবে। ডিভাইসের মূল ফাইল অক্ষত থাকবে, তবে অটো-ব্যাকআপ এগুলো আর নিজে থেকে আপলোড করবে না।"
        confirmLabel="ডিলিট করুন"
        danger
        onConfirm={() => { dispatch({ type: 'DELETE_FILES', cloudIds: sel }); setConfirmDel(false); exitSelect(); }}
        onCancel={() => setConfirmDel(false)}
      />
    </Screen>
  );
}
