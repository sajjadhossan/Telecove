import React, { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, Switch, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import type { QueueStatus, Schedule } from '../lib/types';
import { useApp, useStats, useTheme } from '../state/AppContext';
import { CATEGORIES, CATEGORY_ORDER, SCHEDULES, formatBytes, dailyLabel, formatCountdown } from '../lib/format';
import { AppHeader, Card, Chip, EmptyState, GhostButton, IconBtn, PrimaryButton, ProgressBar, Screen, SectionTitle } from '../components/ui';
import { mediaScanSupported, ensureMediaPermission } from '../lib/mediaScan';
import { contactsSupported, backupContacts } from '../lib/contacts';
import { QueueCard } from '../components/QueueCard';
import { DevicePreviewCard } from '../components/DevicePreviewCard';

const ORDER: Record<QueueStatus, number> = { uploading: 0, waiting: 1, queued: 2, paused: 3, error: 4, done: 5 };

const NET_LABEL: Record<string, { label: string; icon: string }> = {
  wifi: { label: 'ওয়াই-ফাই', icon: 'wifi' },
  cellular: { label: 'মোবাইল ডেটা', icon: 'cellular' },
  other: { label: 'অন্য নেটওয়ার্ক', icon: 'globe' },
  unknown: { label: 'নেটওয়ার্ক তথ্য নেই', icon: 'help-circle' },
};

export default function BackupScreen() {
  const c = useTheme();
  const navigation = useNavigation<any>();
  const { state, dispatch, pickAndQueue, startWatchAndScan, stopWatchAndClear, renewWatchAndScan } = useApp();
  const stats = useStats();
  const [expanded, setExpanded] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);

  const sorted = useMemo(() => [...state.queue].sort((a, b) => ORDER[a.status] - ORDER[b.status]), [state.queue]);
  const queuedCount = sorted.filter((q) => q.status === 'queued').length;
  const visible = useMemo(() => {
    let seen = 0;
    return sorted.filter((q) => {
      if (q.status !== 'queued') return true;
      seen += 1;
      return expanded || seen <= 4;
    });
  }, [sorted, expanded]);
  const hiddenCount = expanded ? 0 : Math.max(0, queuedCount - 4);
  const allPaused = stats.queueActive.length > 0 && stats.queueActive.every((q) => q.status === 'paused');
  const busyRestore = new Set(state.queue.filter((q) => q.direction === 'restore' && q.status !== 'done' && q.status !== 'error').map((q) => q.sourceId));
  const restoreIds = state.cloud.filter((f) => !busyRestore.has(f.sourceId) && !f.restoredAt).map((f) => f.id);
  const failedItems = useMemo(() => state.queue.filter((q) => q.status === 'error'), [state.queue]);
  const net = NET_LABEL[state.env.network] || NET_LABEL.unknown;

  const doContacts = async () => {
    if (!contactsSupported()) {
      dispatch({ type: 'TOAST', text: 'ওয়েবে কন্টাক্ট অ্যাক্সেস নেই — নেটিভ বিল্ডে সমর্থিত', kind: 'info', ttl: 4 });
      return;
    }
    const f = await backupContacts();
    if (f) dispatch({ type: 'REGISTER_FILES', files: [f], mode: 'manual' });
    else dispatch({ type: 'TOAST', text: 'কন্টাক্ট অনুমতি দেওয়া হয়নি', kind: 'info' });
  };

  const toggleMediaScan = async (v: boolean) => {
    if (v) {
      const ok = await ensureMediaPermission();
      if (!ok) {
        dispatch({ type: 'TOAST', text: 'গ্যালারি অনুমতি দেওয়া হয়নি — সেটিংস থেকে অনুমতি দিন', kind: 'info', ttl: 4 });
        return;
      }
    }
    dispatch({ type: 'UPDATE_SETTINGS', patch: { mediaScan: v } });
    if (v) dispatch({ type: 'TOAST', text: 'গ্যালারি অটো-স্ক্যান চালু — নতুন ছবি/ভিডিও/অডিও নিজে থেকেই ব্যাকআপ হবে', kind: 'success', ttl: 3.5 });
  };

  const header = (
    <View>
      {/* স্ক্যান ও ব্যাকআপ ড্যাশবোর্ড */}
      <Card>
        <Text style={{ color: c.text, fontSize: 14.5, fontWeight: '800' }}>স্ক্যান ও ব্যাকআপ ড্যাশবোর্ড</Text>
        <Text style={{ color: c.sub, fontSize: 11, marginTop: 2, marginBottom: 12 }}>হিসাবের ভিত্তি: অ্যাক্সেসযোগ্য ডেটা — পুরো ফোনের ফাইল নিচের "ফোনের ফাইল" কার্ডে</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {[
            { l: 'পাওয়া', n: stats.foundCount, b: stats.foundBytes, col: c.accent },
            { l: 'নির্বাচিত', n: stats.selectedCount, b: stats.selectedBytes, col: c.accent },
            { l: 'সম্পন্ন', n: stats.doneFiles, b: stats.doneBytes, col: c.success },
            { l: 'অপেক্ষমাণ', n: stats.pendingFiles.length, b: stats.pendingSize, col: c.warning },
            { l: 'ব্যর্থ', n: stats.failedCount, b: stats.failedBytes, col: c.danger },
            { l: 'বাদ দেওয়া', n: stats.ignoredCount, b: stats.ignoredBytes, col: c.sub },
          ].map((t) => (
            <View key={t.l} style={{ width: '31%', flexGrow: 1, backgroundColor: c.card2, borderRadius: 12, padding: 10 }}>
              <Text style={{ color: c.sub, fontSize: 10.5, fontWeight: '700' }}>{t.l}</Text>
              <Text style={{ color: t.col, fontSize: 15, fontWeight: '800', marginTop: 2 }}>{t.n}</Text>
              <Text style={{ color: c.sub, fontSize: 10 }}>{formatBytes(t.b)}</Text>
            </View>
          ))}
        </View>
        <View style={{ marginTop: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ color: c.sub, fontSize: 11 }}>ফাইল অগ্রগতি</Text>
            <Text style={{ color: c.sub, fontSize: 11 }}>{stats.doneFiles}/{stats.selectedCount}</Text>
          </View>
          <ProgressBar value={stats.filesPct} color={c.success} style={{ marginTop: 4 }} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
            <Text style={{ color: c.sub, fontSize: 11 }}>বাইট অগ্রগতি</Text>
            <Text style={{ color: c.sub, fontSize: 11 }}>{formatBytes(stats.doneBytes)}/{formatBytes(stats.selectedBytes)}</Text>
          </View>
          <ProgressBar value={stats.bytesPct} color={c.accent} style={{ marginTop: 4 }} />
        </View>
        <Text style={{ color: c.sub, fontSize: 11, marginTop: 10 }} numberOfLines={1}>
          {stats.currentFile ? `বর্তমান: ${stats.currentFile} • ${stats.liveSpeed.toFixed(1)} MB/s` : 'কোনো ট্রান্সফার চলছে না'}
        </Text>
        {stats.failedCount > 0 && (
          <GhostButton label={`সব ব্যর্থ রিট্রই (${stats.failedCount})`} icon="refresh" small onPress={() => dispatch({ type: 'RETRY_FAILED' })} style={{ marginTop: 10 }} />
        )}
      </Card>

      {failedItems.length > 0 && (
        <Card style={{ marginTop: 14 }}>
          <Text style={{ color: c.text, fontSize: 14.5, fontWeight: '800' }}>ব্যর্থ ফাইল পুনরায় আপলোড</Text>
          <Text style={{ color: c.sub, fontSize: 11, marginTop: 2 }}>কারণ ঠিক করে (অনুমতি/নেটওয়ার্ক/সীমা) আবার চেষ্টা করুন</Text>
          {failedItems.map((q) => {
            const p = state.sources.find((s) => s.id === q.sourceId)?.path;
            return (
              <View key={q.id} style={{ flexDirection: 'row', gap: 8, marginTop: 10, alignItems: 'flex-start' }}>
                <Ionicons name="alert-circle" size={16} color={c.danger} style={{ marginTop: 2 }} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.text, fontSize: 12.5, fontWeight: '600' }} numberOfLines={1}>{q.name}</Text>
                  {p && <Text style={{ color: c.sub, fontSize: 10, fontFamily: 'monospace' }} numberOfLines={1}>{p}</Text>}
                  <Text style={{ color: c.sub, fontSize: 10.5, marginTop: 2 }} numberOfLines={2}>{q.error}</Text>
                </View>
                <GhostButton small label={q.direction === 'restore' ? 'পুনরায় রিস্টোর' : 'পুনরায় আপলোড'} onPress={() => dispatch({ type: 'RESUME_ITEM', id: q.id })} />
              </View>
            );
          })}
          <GhostButton label={`সব পুনরায় আপলোড (${failedItems.length})`} icon="refresh" small onPress={() => dispatch({ type: 'RETRY_FAILED' })} style={{ marginTop: 12 }} />
        </Card>
      )}

      {(state.scan.inaccessible.length > 0 || state.scan.permissions.some((p) => !p.granted)) && (
        <Card style={{ marginTop: 14 }}>
          <Text style={{ color: c.text, fontSize: 14.5, fontWeight: '800' }}>স্ক্যান সমস্যা ও অনুমতি</Text>
          {state.scan.inaccessible.map((i) => (
            <View key={i.path} style={{ flexDirection: 'row', gap: 8, marginTop: 8, alignItems: 'flex-start' }}>
              <Ionicons name="folder-open" size={14} color={c.warning} style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontSize: 12, fontFamily: 'monospace' }} numberOfLines={1}>{i.path}</Text>
                <Text style={{ color: c.sub, fontSize: 10.5 }}>{i.reason}</Text>
              </View>
            </View>
          ))}
          {state.scan.permissions.filter((p) => !p.granted).map((p) => (
            <View key={p.label} style={{ flexDirection: 'row', gap: 8, marginTop: 8, alignItems: 'flex-start' }}>
              <Ionicons name="lock-closed" size={14} color={c.danger} style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontSize: 12 }}>{p.label}</Text>
                <Text style={{ color: c.sub, fontSize: 10.5 }}>{p.note || 'অনুমতি নেই'}</Text>
              </View>
            </View>
          ))}
        </Card>
      )}

      {/* ম্যানুয়াল ব্যাকআপ */}
      <Card style={{ marginTop: 14 }}>
        <PrimaryButton
          label={stats.eligibleCount > 0 ? `সব ব্যাকআপ করুন (${stats.eligibleCount}টি ফাইল)` : stats.pendingFiles.length > 0 ? 'সব ফাইল কিউতে প্রসেস হচ্ছে…' : state.sources.length === 0 ? 'ফাইল বাছাই করে ব্যাকআপ শুরু করুন' : 'সব ফাইল ব্যাকআপ করা হয়েছে ✓'}
          icon="cloud-upload"
          disabled={stats.eligibleCount === 0 && (stats.pendingFiles.length > 0 || state.sources.length > 0)}
          onPress={() => (stats.eligibleCount > 0 ? dispatch({ type: 'START_BACKUP' }) : void pickAndQueue())}
        />
        <Text style={{ color: c.sub, fontSize: 11.5, marginTop: 10, lineHeight: 17, textAlign: 'center' }}>
          {stats.eligibleCount === 0 && stats.pendingFiles.length > 0
            ? 'বাকি ফাইলগুলো ইতিমধ্যে কিউতে আছে'
            : state.sources.length === 0
              ? 'বাটন চাপলেই ফাইল পিকার খুলবে — বাছাই করা ফাইল সাথে সাথে ব্যাকআপ কিউতে যাবে'
              : 'ম্যানুয়াল ব্যাকআপ ওয়াই-ফাই/চার্জিং সীমাবদ্ধতা উপেক্ষা করে চলে'}
        </Text>
      </Card>

      {/* ব্যাকআপ থেকে ফেরত আনা */}
      <SectionTitle title="ব্যাকআপ থেকে ফেরত আনা" style={{ marginTop: 20 }} />
      <Card>
        <PrimaryButton
          label={restoreIds.length > 0 ? `সব ফাইল ফেরত আনুন (${restoreIds.length}টি)` : state.cloud.length > 0 ? 'সব ফাইল ফেরত আনা হয়েছে ✓' : 'ক্লাউডে ফাইল নেই — আগে ব্যাকআপ করুন'}
          icon="download"
          disabled={restoreIds.length === 0}
          onPress={() => dispatch({ type: 'RESTORE_FILES', cloudIds: restoreIds })}
        />
        <Text style={{ color: c.sub, fontSize: 11.5, marginTop: 10, lineHeight: 17, textAlign: 'center' }}>
          {state.session?.mode === 'mtproto' || state.session?.mode === 'direct'
            ? 'Saved Messages থেকে আসল ডাউনলোড (২ GB/ফাইল পর্যন্ত) — ফাইল ডিভাইসে সেভ/শেয়ার হবে'
            : 'টেলিগ্রাম থেকে আসল ডাউনলোড (Bot API-তে ২০ MB/ফাইল; Local Server-এ ২০০০ MB) — ফাইল ডিভাইসে সেভ/শেয়ার হবে'}
        </Text>
      </Card>

      {/* ফোনের আসল ফাইল প্রিভিউ */}
      <DevicePreviewCard onOpen={(params) => navigation.navigate('DeviceFiles', params)} />

      {/* আসল ফাইল সোর্স */}
      <SectionTitle title="ব্যাকআপ সোর্স — আসল ফাইল" style={{ marginTop: 20 }} />
      <Card>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton label="ফাইল বাছাই করুন" icon="add-circle" small onPress={() => void pickAndQueue()} style={{ flex: 1 }} />
          <GhostButton
            label={state.watchName ? 'ওয়াচ বন্ধ' : 'ফোল্ডার ওয়াচ'}
            icon={state.watchName ? 'stop-circle' : 'folder-open'}
            small
            onPress={() => void (state.watchName ? stopWatchAndClear() : startWatchAndScan())}
            style={{ flex: 1 }}
          />
        </View>
        <Pressable
          onPress={() => navigation.navigate('DeviceFiles')}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, backgroundColor: c.accent + '12', borderRadius: 12, padding: 10, opacity: pressed ? 0.85 : 1 })}
        >
          <Ionicons name="phone-portrait" size={18} color={c.accent} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.text, fontSize: 12.5, fontWeight: '700' }}>ডিভাইস স্টোরেজ — সব ফোল্ডার ও হাইড ফাইল</Text>
            <Text style={{ color: c.sub, fontSize: 10.5, marginTop: 1 }}>ছবি, ভিডিও, ডকুমেন্ট, APK, ডাউনলোড — সব দেখুন ও ব্যাকআপ করুন</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={c.accent} />
        </Pressable>
        {state.watchName ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, backgroundColor: c.success + '14', borderRadius: 12, padding: 10 }}>
            <Ionicons name="eye" size={16} color={c.success} />
            <Text style={{ color: c.text, fontSize: 12.5, fontWeight: '600', flex: 1 }} numberOfLines={1}>
              ওয়াচ চলছে: {state.watchName} — নতুন ফাইল নিজে থেকেই ব্যাকআপ হবে
            </Text>
          </View>
        ) : (
          <Text style={{ color: c.sub, fontSize: 11.5, marginTop: 10, lineHeight: 17 }}>
            ফোল্ডার ওয়াচ (Chrome/Edge): একবার অনুমতি দিলে ফোল্ডারের সব ফাইল ও নতুন ফাইল অটো-ব্যাকআপ হবে। অন্য ব্রাউজারে ফাইল বাছাই করুন।
          </Text>
        )}
        {state.watchPending && !state.watchName && (
          <View style={{ marginTop: 12, backgroundColor: c.warning + '14', borderWidth: 1, borderColor: c.warning + '40', borderRadius: 12, padding: 10, gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="alert-circle" size={16} color={c.warning} />
              <Text style={{ color: c.text, fontSize: 12.5, fontWeight: '600', flex: 1, lineHeight: 17 }}>
                ওয়াচ থেমে আছে: {state.watchPending} — রিলোডের পর ব্রাউজারের অনুমতি নবায়ন দরকার
              </Text>
            </View>
            <GhostButton label="ওয়াচ অনুমতি নবায়ন করুন" icon="refresh" small onPress={() => void renewWatchAndScan()} />
          </View>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, backgroundColor: c.card2, borderRadius: 12, padding: 10 }}>
          <Ionicons name="people" size={17} color={c.accent} />
          <Text style={{ color: c.text, fontSize: 12.5, fontWeight: '600', flex: 1 }}>কন্টাক্ট ব্যাকআপ (.vcf)</Text>
          <GhostButton small label={contactsSupported() ? 'ব্যাকআপ' : 'অসমর্থিত'} onPress={() => void doContacts()} />
        </View>
        {mediaScanSupported() ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, backgroundColor: c.card2, borderRadius: 12, padding: 10 }}>
            <Ionicons name="images" size={17} color={c.accent} />
            <Text style={{ color: c.text, fontSize: 12.5, fontWeight: '600', flex: 1 }}>গ্যালারি অটো-স্ক্যান (ছবি/ভিডিও/অডিও)</Text>
            <Switch value={state.settings.mediaScan} onValueChange={(v) => void toggleMediaScan(v)} trackColor={{ false: c.border, true: c.accent }} thumbColor="#fff" style={{ transform: [{ scale: 0.85 }] }} />
          </View>
        ) : (
          <Text style={{ color: c.sub, fontSize: 11, marginTop: 10, lineHeight: 16 }}>ওয়েবে গ্যালারি স্ক্যান নেই — ফাইল পিকার/ফোল্ডার ওয়াচ ব্যবহার করুন; নেটিভ বিল্ডে গ্যালারি অটো-স্ক্যান টগল পাওয়া যাবে</Text>
        )}
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
          <Chip label={net.label} color={state.env.network === 'cellular' ? c.warning : c.accent} icon={net.icon} />
          <Chip
            label={state.env.charging === true ? 'চার্জে আছে' : state.env.charging === false ? 'চার্জে নেই' : 'ব্যাটারি তথ্য নেই'}
            color={state.env.charging === false ? c.warning : c.success}
            icon="battery-charging"
          />
        </View>
        <Text style={{ color: c.sub, fontSize: 11, marginTop: 8, lineHeight: 16 }}>নেটওয়ার্ক ও চার্জিং তথ্য ডিভাইসের আসল সেন্সর থেকে পড়া হয়</Text>
      </Card>

      {/* অটো ব্যাকআপ সেটিংস */}
      <SectionTitle title="অটো ব্যাকআপ" style={{ marginTop: 20 }} />
      <Card pad={false} style={{ paddingHorizontal: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: c.border }}>
          <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: c.success + '22', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="flash" size={18} color={c.success} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.text, fontSize: 14.5, fontWeight: '600' }}>অটো ব্যাকআপ</Text>
            <Text style={{ color: c.sub, fontSize: 11.5, marginTop: 2 }}>
              {state.settings.autoBackup
                ? state.settings.schedule === 'daily'
                  ? `পরবর্তী রান: ${dailyLabel(Date.now())}`
                  : `পরবর্তী স্ক্যান ${formatCountdown(Math.max(0, Math.ceil(state.scanIn)))} পরে`
                : 'নতুন ফাইল নিজে থেকে ব্যাকআপ হবে না'}
            </Text>
          </View>
          <Switch value={state.settings.autoBackup} onValueChange={() => dispatch({ type: 'TOGGLE_AUTO' })} trackColor={{ false: c.border, true: c.accent }} thumbColor="#fff" />
        </View>

        <Pressable onPress={() => setScheduleOpen(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: c.border }}>
          <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: c.accent + '22', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="timer" size={18} color={c.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.text, fontSize: 14.5, fontWeight: '600' }}>স্ক্যান শিডিউল</Text>
            <Text style={{ color: c.sub, fontSize: 11.5, marginTop: 2 }}>
              {SCHEDULES[state.settings.schedule].label}
              {state.settings.schedule === 'daily' ? ` • ${dailyLabel(Date.now())}` : ''}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={17} color={c.sub} />
        </Pressable>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: c.border }}>
          <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: c.accent + '22', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="wifi" size={18} color={c.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.text, fontSize: 14.5, fontWeight: '600' }}>শুধু ওয়াই-ফাইতে</Text>
            <Text style={{ color: c.sub, fontSize: 11.5, marginTop: 2 }}>মোবাইল ডেটা খরচ হবে না</Text>
          </View>
          <Switch value={state.settings.wifiOnly} onValueChange={(v) => dispatch({ type: 'UPDATE_SETTINGS', patch: { wifiOnly: v } })} trackColor={{ false: c.border, true: c.accent }} thumbColor="#fff" />
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13 }}>
          <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: c.warning + '22', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="battery-charging" size={18} color={c.warning} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.text, fontSize: 14.5, fontWeight: '600' }}>শুধু চার্জিংয়ের সময়</Text>
            <Text style={{ color: c.sub, fontSize: 11.5, marginTop: 2 }}>ব্যাটারি বাঁচাতে ভারী আপলোড চার্জে বসলে</Text>
          </View>
          <Switch value={state.settings.chargingOnly} onValueChange={(v) => dispatch({ type: 'UPDATE_SETTINGS', patch: { chargingOnly: v } })} trackColor={{ false: c.border, true: c.accent }} thumbColor="#fff" />
        </View>
      </Card>

      {/* ক্যাটাগরি */}
      <SectionTitle title="ক্যাটাগরি — A to Z" style={{ marginTop: 20 }} />
      <Card pad={false} style={{ paddingHorizontal: 16 }}>
        {CATEGORY_ORDER.map((cat, i) => {
          const meta = CATEGORIES[cat];
          const backed = stats.byCat[cat];
          const dev = stats.deviceByCat[cat];
          const pending = Math.max(0, dev.count - backed.count);
          const pct = dev.count > 0 ? (backed.count / dev.count) * 100 : 100;
          return (
            <View key={cat} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: i === CATEGORY_ORDER.length - 1 ? 0 : 1, borderBottomColor: c.border }}>
              <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: meta.color + '22', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={meta.icon as any} size={18} color={meta.color} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontSize: 14, fontWeight: '600' }}>{meta.label}</Text>
                <Text style={{ color: c.sub, fontSize: 11, marginTop: 2 }}>{backed.count}/{dev.count} ব্যাকআপ • {pending > 0 ? `${pending}টি বাকি` : 'সম্পূর্ণ ✓'}</Text>
                <ProgressBar value={pct} color={meta.color} height={4} style={{ marginTop: 6 }} />
              </View>
              <IconBtn name="cloud-upload" size={19} color={pending > 0 ? c.accent : c.sub + '60'} onPress={() => dispatch({ type: 'START_BACKUP', categories: [cat] })} style={{ width: 34, height: 34 }} />
              <Switch value={state.settings.categories[cat]} onValueChange={() => dispatch({ type: 'TOGGLE_CATEGORY', cat })} trackColor={{ false: c.border, true: c.accent }} thumbColor="#fff" style={{ transform: [{ scale: 0.85 }] }} />
            </View>
          );
        })}
      </Card>

      {/* কিউ */}
      <SectionTitle
        title={`ট্রান্সফার কিউ${stats.queueActive.length > 0 ? ` (${stats.queueActive.length})` : ''}`}
        style={{ marginTop: 20 }}
        action={stats.doneItems.length > 0 ? 'সম্পন্ন মুছুন' : undefined}
        onAction={() => dispatch({ type: 'CLEAR_DONE' })}
      />
    </View>
  );

  return (
    <Screen>
      <AppHeader
        title="ব্যাকআপ"
        subtitle={`${stats.pendingFiles.length}টি ফাইল অপেক্ষমাণ • ${formatBytes(stats.pendingSize)}`}
        right={stats.queueActive.length > 0 ? <IconBtn name={allPaused ? 'play-circle' : 'pause-circle'} size={26} color={allPaused ? c.success : c.warning} onPress={() => dispatch({ type: allPaused ? 'RESUME_ALL' : 'PAUSE_ALL' })} /> : undefined}
      />
      <FlatList
        data={visible}
        keyExtractor={(q) => q.id}
        renderItem={({ item }) => <QueueCard item={item} />}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <Card>
            <EmptyState icon="checkmark-done-circle" title="কিউ খালি" sub={stats.pendingFiles.length > 0 ? 'নতুন ফাইল ব্যাকআপ করতে উপরের বাটন চাপুন' : 'ফাইল বাছাই করুন বা ফোল্ডার ওয়াচ চালু করুন — সবকিছু আসল টেলিগ্রাম ক্লাউডে যাবে'} />
          </Card>
        }
        ListFooterComponent={
          hiddenCount > 0 || (expanded && queuedCount > 4) ? (
            <Pressable onPress={() => setExpanded((e) => !e)} style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9, marginTop: 2 }}>
              <Ionicons name={(expanded ? 'chevron-up' : 'chevron-down') as any} size={14} color={c.accent} />
              <Text style={{ color: c.accent, fontSize: 12.5, fontWeight: '700' }}>{expanded ? 'কম দেখুন' : `আরও ${hiddenCount}টি অপেক্ষমাণ দেখুন`}</Text>
            </Pressable>
          ) : null
        }
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 36 }}
        showsVerticalScrollIndicator={false}
      />

      {/* শিডিউল মোডাল */}
      <Modal visible={scheduleOpen} transparent animationType="fade" onRequestClose={() => setScheduleOpen(false)}>
        <Pressable onPress={() => setScheduleOpen(false)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
          <Pressable onPress={(e) => e.stopPropagation()} style={{ backgroundColor: c.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, paddingBottom: 34, borderTopWidth: 1, borderColor: c.border }}>
            <Text style={{ color: c.text, fontSize: 16, fontWeight: '800', marginBottom: 6 }}>স্ক্যান শিডিউল</Text>
            <Text style={{ color: c.sub, fontSize: 11.5, marginBottom: 10, lineHeight: 17 }}>দৈনিক রান লোকাল সময় রাত ২:০০-এ হয়; ডিভাইস বন্ধ থাকলে মিস হওয়া রান চালু হওয়ার পর ক্যাচ-আপ স্ক্যান হিসেবে চলে</Text>
            {(Object.keys(SCHEDULES) as Schedule[]).map((k) => (
              <Pressable key={k} onPress={() => { dispatch({ type: 'UPDATE_SETTINGS', patch: { schedule: k } }); setScheduleOpen(false); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13 }}>
                <Ionicons name="time-outline" size={19} color={state.settings.schedule === k ? c.accent : c.sub} />
                <Text style={{ color: c.text, fontSize: 14.5, fontWeight: '600', flex: 1 }}>{SCHEDULES[k].label}</Text>
                {state.settings.schedule === k && <Ionicons name="checkmark-circle" size={20} color={c.accent} />}
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}
