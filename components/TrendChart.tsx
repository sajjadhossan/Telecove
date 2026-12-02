import React from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '../state/AppContext';
import { formatBytes } from '../lib/format';

// গত ৭ দিনের দৈনিক ব্যাকআপ বাইটের বার চার্ট (আসল অ্যাক্টিভিটি ডেটা থেকে)
export function TrendChart({ days }: { days: { label: string; value: number }[] }) {
  const c = useTheme();
  const max = Math.max(1, ...days.map((d) => d.value));
  const H = 84;
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: H + 16 }}>
        {days.map((d, i) => {
          const h = d.value > 0 ? Math.max(6, (d.value / max) * H) : 4;
          const today = i === days.length - 1;
          return (
            <View key={i} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: H + 16 }}>
              {d.value > 0 && (
                <Text style={{ color: c.sub, fontSize: 8.5, marginBottom: 3 }} numberOfLines={1}>
                  {formatBytes(d.value)}
                </Text>
              )}
              <View style={{ width: '100%', maxWidth: 34, height: h, borderRadius: 6, backgroundColor: d.value > 0 ? (today ? c.accent : c.accent + '99') : c.glass }} />
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
        {days.map((d, i) => (
          <Text key={i} style={{ flex: 1, textAlign: 'center', color: i === days.length - 1 ? c.accent : c.sub, fontSize: 9.5, fontWeight: i === days.length - 1 ? '800' : '600' }}>
            {d.label}
          </Text>
        ))}
      </View>
    </View>
  );
}