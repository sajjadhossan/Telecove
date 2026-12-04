import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { Category } from '../lib/types';
import { CATEGORIES, formatBytes, timeAgo } from '../lib/format';
import { useTheme } from '../state/AppContext';
import { MediaThumb } from './ui';
import { useVideoThumb } from '../lib/videoThumb';

interface Props {
  name: string;
  category: Category;
  size: number;
  at: number;
  subtitle?: string;
  selected?: boolean;
  selecting?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  right?: React.ReactNode;
  previewUri?: string;
  thumbSourceId?: string;
  duplicate?: boolean;
}

export function FileRow({ name, category, size, at, subtitle, selected, selecting, onPress, onLongPress, right, previewUri, thumbSourceId, duplicate }: Props) {
  const vthumb = useVideoThumb(thumbSourceId, category);
  const preview = previewUri ?? vthumb;
  const c = useTheme();
  const meta = CATEGORIES[category];
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={300}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 14,
        backgroundColor: selected ? c.accent + '1C' : pressed ? c.glass : 'transparent',
      })}
    >
      {preview ? (
        <MediaThumb uri={preview} style={{ width: 46, height: 46, borderRadius: 13 }} />
      ) : (
        <LinearGradient colors={meta.grad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 46, height: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={meta.icon as any} size={21} color="#fff" />
        </LinearGradient>
      )}
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.text, fontSize: 14, fontWeight: '600' }} numberOfLines={1} ellipsizeMode="middle">{name}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 }}>
          <Text style={{ color: c.sub, fontSize: 12, flexShrink: 1 }} numberOfLines={1}>{subtitle || `${formatBytes(size)} • ${timeAgo(at)}`}</Text>
          {duplicate && (
            <View style={{ backgroundColor: '#F5A62322', borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 }}>
              <Text style={{ color: '#F5A623', fontSize: 9.5, fontWeight: '800' }}>ডুপ্লিকেট</Text>
            </View>
          )}
        </View>
      </View>
      {selecting ? (
        <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: selected ? c.accent : c.sub + '80', backgroundColor: selected ? c.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
          {selected && <Ionicons name="checkmark" size={15} color="#fff" />}
        </View>
      ) : (
        right || <Ionicons name="chevron-forward" size={17} color={c.sub} />
      )}
    </Pressable>
  );
}
