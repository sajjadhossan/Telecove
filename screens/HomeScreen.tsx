import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Switch, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useApp, useStats, useTheme } from '../state/AppContext';
import { CATEGORIES, CATEGORY_ORDER, formatBytes, dailyLabel, formatCountdown, formatEta } from '../lib/format';
import { Avatar, Card, EmptyState, ProgressBar, Screen, SectionTitle } from '../components/ui';
import { DonutChart } from '../components/DonutChart';
import { TrendChart } from '../components/TrendChart';

const BN_DAYS = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহ', 'শুক্র', 'শনি'];
import { ActivityRow } from '../components/ActivityRow';

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'শুভ সকাল';
  if (h < 17) return 'শুভ দুপুর';
  if (h < 20) return 'শুভ সন্ধ্যা';
  return 'শুভ রাত্রি';
}

export default function HomeScreen({ navigation }: any) {
  const c = useTheme();
  const { state, dispatch, pickAndQueue } = useApp();
  const stats = useStats();
  const [refreshing, setRefreshing] = useState(false);
  const session = state.session!;
  const allPaused = stats.queueActive.length > 0 && stats.queueActive.every((q) => q.status === 'paused');

  const sync = () => {
    setRefreshing(true);
    setTimeout(() => {
      setRefreshing(false);
      dispatch({ type: 'TOAST', text: 'ক্লাউড সিঙ্ক সম্পন্ন — সব আপ টু ডেট', kind: 'success' });
    }, 900);
  };

  const quick = [
    { icon: 'cloud-upload', color: c.accent, label: 'ম্যানুয়াল ব্যাকআপ', act: () => navigation.navigate('Backup') },
    { icon: 'folder-open', color: c.warning, label: 'ড্রাইভ খুলুন', act: () => navigation.navigate('Drive') },
    { icon: 'download', color: c.success, label: 'রিস্টোর করুন', act: () => navigation.navigate('Backup') },
    { icon: 'add-circle', color: '#9C6ADE', label: 'ফাইল যোগ করুন', act: () => void pickAndQueue() },
  ];

  const legend = CATEGORY_ORDER.map((cat) => ({ cat, ...stats.byCat[cat] })).filter((x) => x.count > 0).sort((a, b) => b.size - a.size).slice(0, 5);

  // আসল অ্যাক্টিভিটি লগ থেকে গত ৭ দিনের দৈনিক ব্যাকআপ বাইট
  const trend = useMemo(() => {
    const out: { label: string; value: number }[] = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const start = d.getTime();
      const end = start + 86400000;
      const value = state.activity.reduce((a, e) => (e.type === 'backup' && e.size && e.at >= start && e.at < end ? a + e.size : a), 0);
      out.push({ label: BN_DAYS[d.getDay()], value });
    }
    return out;
  }, [state.activity]);
  const trendTotal = trend.reduce((a, b) => a + b.value, 0);

  const header = (
    <View>
      {/* গ্রিটিং */}
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.sub, fontSize: 12.5 }}>{greeting()},</Text>
          <Text style={{ color: c.text, fontSize: 21, fontWeight: '800', marginTop: 2 }}>{session.name.split(' ')[0]} 👋</Text>
        </View>
        <Pressable onPress={() => navigation.navigate('Settings')}>
          <Avatar name={session.name} color={session.color} size={46} />
        </Pressable>
      </View>

      {/* হিরো কার্ড */}
      <LinearGradient colors={['#2AABEE', '#1B7FBF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 22, padding: 18, shadowColor: '#2AABEE', shadowOpacity: 0.3, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="cloud" size={20} color="#fff" />
          <Text style={{ color: '#fff', fontSize: 14.5, fontWeight: '700', flex: 1 }}>টেলিগ্রাম ক্লাউড</Text>
          <View style={{ backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
            <Text style={{ color: '#fff', fontSize: 10.5, fontWeight: '800' }}>আনলিমিটেড</Text>
          </View>
        </View>
        <Text style={{ color: '#fff', fontSize: 32, fontWeight: '800', marginTop: 12 }}>{formatBytes(stats.cloudSize)}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#7CF29C' }} />
          <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12 }}>
            @{session.username} • {stats.cloudCount}টি ফাইল • {formatBytes(stats.pendingSize)} ব্যাকআপ বাকি
          </Text>
        </View>

        {stats.batchActive ? (
          <View style={{ marginTop: 16 }}>
            <ProgressBar value={stats.batchPct} color="#FFFFFF" height={7} />
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 9 }}>
              <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700', flex: 1 }}>
                {Math.floor(stats.batchPct)}% • {stats.activeUploads.length > 0 ? `${stats.activeUploads.length}টি সক্রিয় আপলোড` : 'আপলোড শুরু হচ্ছে…'}
              </Text>
              <Pressable onPress={() => dispatch({ type: allPaused ? 'RESUME_ALL' : 'PAUSE_ALL' })} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.22)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
                <Ionicons name={(allPaused ? 'play' : 'pause') as any} size={12} color="#fff" />
                <Text style={{ color: '#fff', fontSize: 11.5, fontWeight: '800' }}>{allPaused ? 'চালু করুন' : 'বিরতি'}</Text>
              </Pressable>
            </View>
            <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 11, marginTop: 6 }}>
              {stats.liveSpeed > 0.01 ? `${stats.liveSpeed.toFixed(1)} MB/s • ETA ${formatEta(stats.etaSeconds)}` : 'স্পিড মাপা হচ্ছে…'}
            </Text>
          </View>
        ) : stats.eligibleCount > 0 ? (
          <Pressable onPress={() => dispatch({ type: 'START_BACKUP' })} style={{ marginTop: 16, backgroundColor: '#fff', borderRadius: 13, height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <Ionicons name="cloud-upload" size={18} color="#1B7FBF" />
            <Text style={{ color: '#1B7FBF', fontSize: 14.5, fontWeight: '800' }}>এখনই ব্যাকআপ করুন ({stats.eligibleCount})</Text>
          </Pressable>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16, backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 13, padding: 12 }}>
            <Ionicons name="checkmark-circle" size={19} color="#7CF29C" />
            <Text style={{ color: '#fff', fontSize: 13, fontWeight: '700' }}>সবকিছু ব্যাকআপ করা আছে — নিশ্চিন্ত থাকুন</Text>
          </View>
        )}
        {stats.selectedCount > 0 && (
          <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 11, marginTop: 8 }}>
            {stats.doneFiles}/{stats.selectedCount} ফাইল সম্পন্ন • {formatBytes(stats.doneBytes)} ব্যাকআপ
          </Text>
        )}
      </LinearGradient>

      {/* অটো ব্যাকআপ স্ট্যাটাস */}
      <Card style={{ marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
        <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: (state.settings.autoBackup ? c.success : c.sub) + '22', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="flash" size={20} color={state.settings.autoBackup ? c.success : c.sub} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.text, fontSize: 14.5, fontWeight: '700' }}>অটো ব্যাকআপ</Text>
          <Text style={{ color: c.sub, fontSize: 11.5, marginTop: 2 }}>
            {state.settings.autoBackup
              ? state.settings.schedule === 'daily'
                ? `চালু • পরবর্তী রান: ${dailyLabel(Date.now())}`
                : `চালু • পরবর্তী স্ক্যান ${formatCountdown(Math.max(0, Math.ceil(state.scanIn)))} পরে`
              : 'বন্ধ — নতুন ফাইল নিজে থেকে ব্যাকআপ হবে না'}
          </Text>
        </View>
        <Switch value={state.settings.autoBackup} onValueChange={() => dispatch({ type: 'TOGGLE_AUTO' })} trackColor={{ false: c.border, true: c.accent }} thumbColor="#fff" />
      </Card>

      {/* কুইক অ্যাকশন */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 14 }}>
        {quick.map((q) => (
          <Pressable key={q.label} onPress={q.act} style={({ pressed }) => ({ width: '47.5%', flexGrow: 1, backgroundColor: pressed ? c.card2 : c.card, borderRadius: 16, borderWidth: 1, borderColor: c.border, padding: 14, gap: 10 })}>
            <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: q.color + '22', alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={q.icon as any} size={19} color={q.color} />
            </View>
            <Text style={{ color: c.text, fontSize: 13, fontWeight: '700' }}>{q.label}</Text>
          </Pressable>
        ))}
      </View>

      {/* স্টোরেজ বিশ্লেষণ */}
      <SectionTitle title="স্টোরেজ বিশ্লেষণ" style={{ marginTop: 22 }} action="ড্রাইভ" onAction={() => navigation.navigate('Drive')} />
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <DonutChart
          segments={CATEGORY_ORDER.map((cat) => ({ value: stats.byCat[cat].size, color: CATEGORIES[cat].color }))}
          centerTitle={formatBytes(stats.cloudSize)}
          centerSub={`${stats.cloudCount} ফাইল`}
        />
        <View style={{ flex: 1, gap: 8 }}>
          {legend.length === 0 && <Text style={{ color: c.sub, fontSize: 12.5, lineHeight: 18 }}>ব্যাকআপ শুরু করলে এখানে ক্যাটাগরিভিত্তিক বিশ্লেষণ দেখা যাবে</Text>}
          {legend.map((l) => (
            <View key={l.cat} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: CATEGORIES[l.cat].color }} />
              <Text style={{ color: c.text, fontSize: 12.5, fontWeight: '600', flex: 1 }} numberOfLines={1}>{CATEGORIES[l.cat].label}</Text>
              <Text style={{ color: c.sub, fontSize: 11.5 }}>{l.count} • {formatBytes(l.size)}</Text>
            </View>
          ))}
        </View>
      </Card>

      <Card style={{ marginTop: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
          <Text style={{ color: c.text, fontSize: 14.5, fontWeight: '800', flex: 1 }}>ব্যাকআপ ট্রেন্ড (৭ দিন)</Text>
          <Text style={{ color: c.sub, fontSize: 11.5 }}>{formatBytes(trendTotal)} মোট</Text>
        </View>
        <TrendChart days={trend} />
        {trendTotal === 0 && <Text style={{ color: c.sub, fontSize: 11, marginTop: 8 }}>ব্যাকআপ হলে এখানে দৈনিক ট্রেন্ড দেখা যাবে</Text>}
      </Card>

      <SectionTitle title="সাম্প্রতিক অ্যাক্টিভিটি" style={{ marginTop: 22 }} action="সব দেখুন" onAction={() => navigation.navigate('Activity')} />
    </View>
  );

  return (
    <Screen>
      <FlatList
        data={state.activity.slice(0, 6)}
        keyExtractor={(a) => a.id}
        renderItem={({ item }) => <ActivityRow entry={item} />}
        ListHeaderComponent={header}
        ListEmptyComponent={<EmptyState icon="cloud-upload" title="এখনো কোনো অ্যাক্টিভিটি নেই" sub="ব্যাকআপ শুরু করলে প্রতিটি কাজের হিসাব এখানে দেখা যাবে" />}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={sync} tintColor={c.accent} colors={[c.accent]} />}
      />
    </Screen>
  );
}
