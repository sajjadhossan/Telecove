import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { DARK, AVATAR_COLORS } from '../lib/theme';
import { useApp } from '../state/AppContext';

const c = DARK;
const STEPS = ['বট টোকেন যাচাই সম্পন্ন', 'আসল টেলিগ্রাম অ্যাকাউন্ট শনাক্ত', 'ক্লাউড ড্রাইভ ইনডেক্স লোড হচ্ছে…'];

export default function SyncingScreen({ route }: any) {
  const { dispatch } = useApp();
  const [step, setStep] = useState(0);
  const spin = useRef(new Animated.Value(0)).current;
  const done = useRef(false);
  const p = route.params || {};

  useEffect(() => {
    Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1400, easing: Easing.linear, useNativeDriver: true })).start();
  }, [spin]);

  useEffect(() => {
    if (step < STEPS.length) {
      const t = setTimeout(() => setStep((s) => s + 1), 700);
      return () => clearTimeout(t);
    }
    if (!done.current) {
      done.current = true;
      const t = setTimeout(() => {
        dispatch({
          type: 'LOGIN',
          session: {
            mode: p.mode === 'direct' || p.mode === 'mtproto' ? p.mode : 'bot',
            proxyUrl: p.proxyUrl,
            sessionId: p.sessionId,
            apiId: p.apiId,
            apiHash: p.apiHash,
            sessionString: p.sessionString,
            name: p.name || 'টেলিগ্রাম ইউজার',
            username: p.username || '',
            userId: p.userId || 0,
            chatId: p.chatId || 0,
            botUsername: p.botUsername || '',
            botToken: p.botToken || '',
            apiBase: p.apiBase || 'https://api.telegram.org',
            color: AVATAR_COLORS[(p.name || 'x').length % AVATAR_COLORS.length],
            connectedAt: Date.now(),
          },
        });
      }, 450);
      return () => clearTimeout(t);
    }
  }, [step, dispatch, p]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
      <Animated.View style={{ transform: [{ rotate }] }}>
        <Ionicons name="sync-circle" size={84} color={c.accent} />
      </Animated.View>
      <Text style={{ color: c.text, fontSize: 22, fontWeight: '800', marginTop: 24 }}>ক্লাউড প্রস্তুত হচ্ছে…</Text>
      <Text style={{ color: c.sub, fontSize: 13, marginTop: 8, textAlign: 'center' }}>আসল টেলিগ্রাম সার্ভারের সাথে সংযোগ স্থাপন করা হচ্ছে</Text>
      <View style={{ marginTop: 30, gap: 14, alignSelf: 'stretch', maxWidth: 320 }}>
        {STEPS.map((s, i) => (
          <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, opacity: i <= step ? 1 : 0.35 }}>
            {i < step ? (
              <Ionicons name="checkmark-circle" size={22} color={c.success} />
            ) : (
              <Ionicons name="ellipse-outline" size={22} color={i === step ? c.accent : c.sub} />
            )}
            <Text style={{ color: i < step ? c.text : c.sub, fontSize: 14, fontWeight: i === step ? '700' : '500' }}>{s}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
