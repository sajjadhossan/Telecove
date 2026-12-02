import React from 'react';
import { Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { ActivityEntry, ActivityType } from '../lib/types';
import { formatBytes, formatTime } from '../lib/format';
import { useTheme } from '../state/AppContext';

export const ACTIVITY_META: Record<ActivityType, { icon: string; color: string }> = {
  backup: { icon: 'cloud-done', color: '#31B545' },
  restore: { icon: 'download', color: '#2AABEE' },
  delete: { icon: 'trash', color: '#EF5350' },
  system: { icon: 'sparkles', color: '#9C6ADE' },
  scan: { icon: 'search', color: '#F5A623' },
  error: { icon: 'alert-circle', color: '#EF5350' },
};

export function ActivityRow({ entry }: { entry: ActivityEntry }) {
  const c = useTheme();
  const meta = ACTIVITY_META[entry.type];
  const sub = [entry.subtitle, entry.size ? formatBytes(entry.size) : null].filter(Boolean).join(' • ');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 }}>
      <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: meta.color + '20', alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={meta.icon as any} size={18} color={meta.color} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.text, fontSize: 13.5, fontWeight: '600' }} numberOfLines={1} ellipsizeMode="middle">{entry.title}</Text>
        {!!sub && <Text style={{ color: c.sub, fontSize: 11.5, marginTop: 2 }} numberOfLines={1}>{sub}</Text>}
      </View>
      <Text style={{ color: c.sub, fontSize: 11 }}>{formatTime(entry.at)}</Text>
    </View>
  );
}
