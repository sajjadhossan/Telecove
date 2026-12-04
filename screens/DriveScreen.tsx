import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useApp, useStats, useTheme } from '../state/AppContext';
import { CATEGORIES, CATEGORY_ORDER, formatBytes } from '../lib/format';
import type { Category } from '../lib/types';
import { AppHeader, Card, EmptyState, GhostButton, IconBtn, Screen } from '../components/ui';
import { FileRow } from '../components/FileRow';
import { duplicateIds } from '../lib/duplicates';

export default function DriveScreen({ navigation }: any) {
  const c = useTheme();
  const { state, dispatch, refreshIndex } = useApp();
  const stats = useStats();
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState<Category | 'all'>('all');
  const [refreshing, setRefreshing] = useState(false);
  const dupSet = useMemo(() => duplicateIds(state.cloud), [state.cloud]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return state.cloud
      .filter((f) => f.name.toLowerCase().includes(q) && (catFilter === 'all' || f.category === catFilter))
      .sort((a, b) => b.uploadedAt - a.uploadedAt);
  }, [query, state.cloud, catFilter]);

  const sync = () => {
    setRefreshing(true);
    if (state.session?.mode === 'mtproto' || state.session?.mode === 'direct') {
      void refreshIndex().finally(() => setRefreshing(false));
      return;
    }
    setTimeout(() => {
      setRefreshing(false);
      dispatch({ type: 'TOAST', text: 'ক্লাউড সিঙ্ক সম্পন্ন', kind: 'success' });
    }, 800);
  };

  const searching = query.trim().length > 0;

  const foldersHeader = (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.inputBg, borderRadius: 14, borderWidth: 1, borderColor: c.border, paddingHorizontal: 14, height: 48, marginBottom: 14 }}>
        <Ionicons name="search" size={18} color={c.sub} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="ক্লাউডে ফাইল খুঁজুন…"
          placeholderTextColor={c.sub + '90'}
          returnKeyType="search"
          style={{ flex: 1, color: c.text, fontSize: 14.5, height: '100%', outlineStyle: 'none' } as any}
        />
        {searching && <IconBtn name="close-circle" size={18} color={c.sub} onPress={() => setQuery('')} style={{ width: 28, height: 28 }} />}
      </View>

      {searching && (
        <View style={{ marginBottom: 12 }}>
          <Text style={{ color: c.sub, fontSize: 11.5, marginBottom: 8 }}>{results.length}টি ফলাফল</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Pressable
              onPress={() => setCatFilter('all')}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: catFilter === 'all' ? c.accent : c.card, borderWidth: 1, borderColor: catFilter === 'all' ? c.accent : c.border, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 }}
            >
              <Text style={{ color: catFilter === 'all' ? '#fff' : c.sub, fontSize: 11.5, fontWeight: '700' }}>সব</Text>
            </Pressable>
            {CATEGORY_ORDER.map((cat) => {
              const active = catFilter === cat;
              const col = CATEGORIES[cat].color;
              return (
                <Pressable
                  key={cat}
                  onPress={() => setCatFilter(active ? 'all' : cat)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: active ? col : c.card, borderWidth: 1, borderColor: active ? col : c.border, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 }}
                >
                  <Ionicons name={CATEGORIES[cat].icon as any} size={12} color={active ? '#fff' : col} />
                  <Text style={{ color: active ? '#fff' : c.sub, fontSize: 11.5, fontWeight: '700' }}>{CATEGORIES[cat].label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {!searching && (
        <Pressable onPress={() => navigation.navigate('Folder', { category: 'all' })} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
          <LinearGradient colors={['#2AABEE', '#1B7FBF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ borderRadius: 18, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 14 }}>
            <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="albums" size={22} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: '#fff', fontSize: 16, fontWeight: '800' }}>সব ফাইল</Text>
              <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12, marginTop: 3 }}>{stats.cloudCount}টি ফাইল • {formatBytes(stats.cloudSize)}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#fff" />
          </LinearGradient>
        </Pressable>
      )}
    </View>
  );

  return (
    <Screen>
      <AppHeader title="ড্রাইভ" subtitle={`${stats.cloudCount}টি ফাইল • ${formatBytes(stats.cloudSize)} • আনলিমিটেড ক্লাউড`} right={<IconBtn name="refresh" onPress={sync} />} />
      {searching ? (
        <FlatList
          key="search-results"
          data={results}
          keyExtractor={(f) => f.id}
          ListHeaderComponent={foldersHeader}
          renderItem={({ item }) => (
            <FileRow name={item.name} category={item.category} size={item.size} at={item.uploadedAt} thumbSourceId={item.sourceId} duplicate={dupSet.has(item.id)} onPress={() => navigation.navigate('FileDetail', { fileId: item.id })} />
          )}
          ListEmptyComponent={<EmptyState icon="search" title="কিছু পাওয়া যায়নি" sub={`"${query}" নামে কোনো ফাইল ক্লাউডে নেই`} />}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={sync} tintColor={c.accent} colors={[c.accent]} />}
        />
      ) : (
        <FlatList
          key="folder-grid"
          data={CATEGORY_ORDER}
          keyExtractor={(cat) => cat}
          numColumns={2}
          columnWrapperStyle={{ gap: 12 }}
          ListHeaderComponent={foldersHeader}
          renderItem={({ item: cat }) => {
            const meta = CATEGORIES[cat];
            const s = stats.byCat[cat];
            return (
              <Pressable onPress={() => navigation.navigate('Folder', { category: cat })} style={({ pressed }) => ({ flex: 1, backgroundColor: pressed ? c.card2 : c.card, borderRadius: 18, borderWidth: 1, borderColor: c.border, padding: 14, marginBottom: 12, gap: 10 })}>
                <LinearGradient colors={meta.grad} style={{ width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={meta.icon as any} size={21} color="#fff" />
                </LinearGradient>
                <View>
                  <Text style={{ color: c.text, fontSize: 14.5, fontWeight: '700' }}>{meta.label}</Text>
                  <Text style={{ color: c.sub, fontSize: 11.5, marginTop: 3 }}>{s.count}টি ফাইল • {formatBytes(s.size)}</Text>
                </View>
              </Pressable>
            );
          }}
          ListFooterComponent={
            stats.cloudCount === 0 ? (
              <Card style={{ marginTop: 6 }}>
                <EmptyState icon="cloud-upload" title="ক্লাউড এখনো খালি" sub="অটো ব্যাকআপ চলছে — চাইলে এখনই ম্যানুয়ালি সব ফাইল ব্যাকআপ করে ফেলুন">
                  <GhostButton label="ব্যাকআপ শুরু করুন" icon="cloud-upload" small onPress={() => navigation.navigate('Backup')} style={{ marginTop: 14 }} />
                </EmptyState>
              </Card>
            ) : null
          }
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={sync} tintColor={c.accent} colors={[c.accent]} />}
        />
      )}
    </Screen>
  );
}
