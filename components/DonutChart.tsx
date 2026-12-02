import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { useTheme } from '../state/AppContext';

export interface Segment {
  value: number;
  color: string;
}

export function DonutChart({ segments, size = 148, stroke = 17, centerTitle, centerSub }: { segments: Segment[]; size?: number; stroke?: number; centerTitle: string; centerSub: string }) {
  const c = useTheme();
  const r = (size - stroke) / 2;
  const C = 2 * Math.PI * r;
  const total = segments.reduce((a, b) => a + b.value, 0);
  let acc = 0;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.glass} strokeWidth={stroke} fill="none" />
        {total > 0 &&
          segments
            .filter((s) => s.value > 0)
            .map((s, i) => {
              const frac = s.value / total;
              const rot = -90 + acc * 360;
              acc += frac;
              return (
                <G key={i} rotation={rot} origin={`${size / 2}, ${size / 2}`}>
                  <Circle cx={size / 2} cy={size / 2} r={r} stroke={s.color} strokeWidth={stroke} strokeDasharray={`${Math.max(frac * C - 2, 0.5)} ${C}`} strokeLinecap="round" fill="none" />
                </G>
              );
            })}
      </Svg>
      <View style={{ position: 'absolute', alignItems: 'center' }}>
        <Text style={{ color: c.text, fontSize: 19, fontWeight: '800' }}>{centerTitle}</Text>
        <Text style={{ color: c.sub, fontSize: 11, marginTop: 2 }}>{centerSub}</Text>
      </View>
    </View>
  );
}
