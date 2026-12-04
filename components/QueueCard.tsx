import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { QueueItem } from '../lib/types';
import { CATEGORIES, formatBytes } from '../lib/format';
import { errorHint } from '../lib/errorHints';
import { previewUriFor } from '../lib/fileSource';
import { useVideoThumb } from '../lib/videoThumb';
import { useApp, useTheme, MAX_AUTO_RETRIES } from '../state/AppContext';
import { Card, GhostButton, IconBtn, MediaThumb, ProgressBar } from './ui';

export function QueueCard({ item }: { item: QueueItem }) {
  const c = useTheme();
  const { state, dispatch, renewWatchAndScan, renewDestAndRetry, pickAndQueue } = useApp();
  const navigation = useNavigation<any>();
  const meta = CATEGORIES[item.category];
  const remaining = item.size * (1 - item.progress / 100);
  const hint = item.status === 'error' ? errorHint(item.error, state.session?.mode) : null;
  const vthumb = useVideoThumb(item.sourceId, item.category);
  const thumb = item.category === 'photos' ? previewUriFor(item.sourceId) : vthumb;

  const onHint = () => {
    if (!hint) return;
    if (hint.action === 'devguide') navigation.navigate('DevGuide');
    else if (hint.action === 'settings') navigation.navigate('Settings');
    else if (hint.action === 'renew') void renewWatchAndScan();
    else if (hint.action === 'pick') void pickAndQueue();
    else if (hint.action === 'retry') dispatch({ type: 'RESUME_ITEM', id: item.id });
  };

  const statusText =
    item.status === 'uploading'
      ? item.direction === 'backup' ? 'আপলোড হচ্ছে…' : 'রিস্টোর হচ্ছে…'
      : item.status === 'queued'
        ? 'অপেক্ষমাণ'
        : item.status === 'waiting'
          ? item.waitReason || 'অপেক্ষায়'
          : item.status === 'paused'
            ? item.autoPaused ? 'অফলাইনে অটো-পজ — নেটওয়ার্ক ফিরলে চালু হবে' : 'বিরতি দেওয়া হয়েছে'
            : item.status === 'error'
              ? item.retryAt
                ? `অটো-রিট্রই ${Math.max(0, Math.ceil((item.retryAt - Date.now()) / 1000))}s পরে • চেষ্টা ${item.retries || 0}/${MAX_AUTO_RETRIES}`
                : `${item.error || 'ব্যর্থ হয়েছে'} — ম্যানুয়াল রিট্রই করুন`
              : item.direction === 'backup' ? 'ব্যাকআপ সম্পন্ন ✓' : item.skipped ? 'রিস্টোর বাদ (একই নামের ফাইল)' : 'রিস্টোর সম্পন্ন ✓';

  const statusColor =
    item.status === 'uploading' ? c.accent : item.status === 'done' ? c.success : item.status === 'error' ? c.danger : item.status === 'paused' ? c.warning : c.sub;

  const barColor = item.status === 'done' ? c.success : item.status === 'error' ? c.danger : item.status === 'paused' ? c.warning : c.accent;

  return (
    <Card pad={false} style={{ padding: 12, marginBottom: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {thumb ? (
          <MediaThumb uri={thumb} style={{ width: 36, height: 36, borderRadius: 11 }} />
        ) : (
          <LinearGradient colors={meta.grad} style={{ width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={(item.direction === 'restore' ? 'download' : meta.icon) as any} size={17} color="#fff" />
          </LinearGradient>
        )}
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.text, fontSize: 13.5, fontWeight: '600' }} numberOfLines={1} ellipsizeMode="middle">{item.name}</Text>
          <Text style={{ color: c.sub, fontSize: 11, marginTop: 1 }}>
            {formatBytes(item.size)} • {item.mode === 'auto' ? 'অটো' : 'ম্যানুয়াল'}{item.direction === 'restore' ? ' • রিস্টোর' : ''}
          </Text>
        </View>
        {item.status === 'uploading' && <IconBtn name="pause" size={18} onPress={() => dispatch({ type: 'PAUSE_ITEM', id: item.id })} />}
        {(item.status === 'queued' || item.status === 'waiting') && <IconBtn name="pause" size={18} onPress={() => dispatch({ type: 'PAUSE_ITEM', id: item.id })} />}
        {item.status === 'paused' && (
          <>
            <IconBtn name="play" size={18} color={c.success} onPress={() => dispatch({ type: 'RESUME_ITEM', id: item.id })} />
            <IconBtn name="close" size={18} color={c.sub} onPress={() => dispatch({ type: 'CANCEL_ITEM', id: item.id })} />
          </>
        )}
        {item.status === 'error' && (
          <>
            <IconBtn name="refresh" size={18} color={c.accent} onPress={() => dispatch({ type: 'RESUME_ITEM', id: item.id })} />
            <IconBtn name="close" size={18} color={c.sub} onPress={() => dispatch({ type: 'CANCEL_ITEM', id: item.id })} />
          </>
        )}
        {item.status === 'done' && <Ionicons name="checkmark-circle" size={22} color={c.success} />}
      </View>
      <ProgressBar value={item.progress} color={barColor} style={{ marginTop: 10 }} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 7 }}>
        <Text style={{ color: statusColor, fontSize: 11.5, fontWeight: '600' }}>{statusText}</Text>
        <Text style={{ color: c.sub, fontSize: 11.5 }}>
          {item.status === 'uploading' ? `${item.speed.toFixed(1)} MB/s • ${formatBytes(remaining)} বাকি` : `${Math.floor(item.progress)}%`}
        </Text>
      </View>
      {item.status === 'error' && (() => {
        const p = state.sources.find((s) => s.id === item.sourceId)?.path;
        return p ? (
          <Text style={{ color: c.sub, fontSize: 10, fontFamily: 'monospace', marginTop: 6 }} numberOfLines={1}>{p}</Text>
        ) : null;
      })()}
      {item.needsPermission && item.status === 'waiting' && (
        <GhostButton small label="অনুমতি নবায়ন করুন" icon="shield-checkmark" onPress={() => void renewDestAndRetry()} style={{ marginTop: 8 }} />
      )}
      {item.conflict && item.status === 'waiting' && (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          <GhostButton small label="ওভাররাইট" onPress={() => dispatch({ type: 'RESOLVE_CONFLICT', id: item.id, choice: 'overwrite' })} style={{ flex: 1 }} />
          <GhostButton small label="নাম বদলে" onPress={() => dispatch({ type: 'RESOLVE_CONFLICT', id: item.id, choice: 'rename' })} style={{ flex: 1 }} />
          <GhostButton small label="বাদ" onPress={() => dispatch({ type: 'RESOLVE_CONFLICT', id: item.id, choice: 'skip' })} style={{ flex: 1 }} />
        </View>
      )}
      {hint && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, backgroundColor: c.warning + '12', borderWidth: 1, borderColor: c.warning + '35', borderRadius: 10, padding: 8 }}>
          <Ionicons name={hint.icon as any} size={14} color={c.warning} />
          <Text style={{ color: c.sub, fontSize: 11, flex: 1, lineHeight: 15 }}>{hint.text}</Text>
          <Pressable onPress={onHint} accessibilityRole="button" accessibilityLabel={`hint-${hint.action}`} style={{ backgroundColor: c.accent + '1E', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
            <Text style={{ color: c.accent, fontSize: 10.5, fontWeight: '800' }}>{hint.button}</Text>
          </Pressable>
        </View>
      )}
    </Card>
  );
}
