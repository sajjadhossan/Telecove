import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { DARK } from '../lib/theme';
import { DEFAULT_API_BASE, TgError, getMe, getUpdates } from '../lib/telegram';
import { setBotConfig, clearBotConfig } from '../lib/botConfig';
import { BAKED_BOT_API_BASE, BAKED_BOT_TOKEN } from '../lib/buildConfig';
import { friendlyTgError } from '../lib/tgErrors';
import { useApp } from '../state/AppContext';
import { GhostButton, IconBtn, PrimaryButton } from '../components/ui';

const c = DARK;

// একবারের বট সেটআপ: লগইনের পর স্টোরেজ বট ঠিক করা (ফাইল এই বটের চ্যাটে যাবে)
export default function BotSetupScreen({ navigation, route }: any) {
  const insets = useSafeAreaInsets();
  const { state, dispatch } = useApp();
  const payload = route.params?.payload || null;
  const [token, setToken] = useState(state.botConfig?.token || BAKED_BOT_TOKEN);
  const [apiBase, setApiBase] = useState(state.botConfig?.apiBase || BAKED_BOT_API_BASE || DEFAULT_API_BASE);
  const [botName, setBotName] = useState(state.botConfig?.botUsername || '');
  const [phase, setPhase] = useState<'token' | 'chat'>(state.botConfig ? 'chat' : 'token');
  const [chatId, setChatId] = useState(state.botConfig ? String(state.botConfig.chatId) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [polling, setPolling] = useState(false);
  const alive = useRef(true);
  const offset = useRef<number | undefined>(undefined);
  const cfgRef = useRef({
    token: state.botConfig?.token || BAKED_BOT_TOKEN,
    apiBase: state.botConfig?.apiBase || BAKED_BOT_API_BASE || DEFAULT_API_BASE,
  });

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // আগে থেকে বট সেটআপ থাকলে, বা direct/mtproto লগইনে বট বাধ্যতামূলক না হলে সরাসরি এগিয়ে যায়
  useEffect(() => {
    if (!payload) return;
    if (state.botConfig || payload.mode === 'direct' || payload.mode === 'mtproto') {
      navigation.navigate('Syncing', payload);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const verify = async () => {
    setBusy(true);
    setError('');
    try {
      const cfg = { token: token.trim(), apiBase: apiBase.trim().replace(/\/$/, '') || DEFAULT_API_BASE };
      const me = await getMe(cfg);
      if (!me.username) throw new TgError('বটের ইউজারনেম নেই — BotFather-এ সেটআপ সম্পন্ন করুন', 400);
      cfgRef.current = cfg;
      setBotName(me.username);
      setPhase('chat');
      setPolling(true);
      poll(cfg);
    } catch (e: any) {
      setError(friendlyTgError(e, 'টেলিগ্রাম সার্ভারে পৌঁছানো যায়নি'));
    } finally {
      setBusy(false);
    }
  };

  // বিল্ডে বেক করা বট টোকেন থাকলে প্রথম লগইনে নিজে থেকেই যাচাই করে নিই
  const autoTried = useRef(false);
  useEffect(() => {
    if (autoTried.current) return;
    if (!payload || payload.mode !== 'bot' || state.botConfig) return;
    if (!BAKED_BOT_TOKEN) return;
    autoTried.current = true;
    void verify();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const poll = async (cfg: { token: string; apiBase: string }) => {
    while (alive.current) {
      try {
        const updates = await getUpdates(cfg, offset.current, 8);
        for (const u of updates) {
          offset.current = u.update_id + 1;
          const msg = u.message;
          if (msg?.chat?.type === 'private' && msg?.from?.id && !msg.from.is_bot) {
            if (alive.current) {
              setChatId(String(msg.chat.id));
              setPolling(false);
            }
            return;
          }
        }
      } catch {
        await new Promise((r) => setTimeout(r, 2500));
      }
    }
  };

  const save = async () => {
    const id = Number(chatId);
    if (!id) {
      setError('chat_id দিন অথবা টেলিগ্রামে বটের সাথে Start চাপুন');
      return;
    }
    const cfg = { token: cfgRef.current.token || token.trim(), chatId: id, botUsername: botName, apiBase: cfgRef.current.apiBase || apiBase.trim() };
    await setBotConfig(cfg);
    dispatch({ type: 'BOT_CONFIG', config: cfg });
    dispatch({ type: 'TOAST', text: `স্টোরেজ বট সেট: @${botName} — ফাইল এই বটের চ্যাটে যাবে`, kind: 'success', ttl: 3.5 });
    if (payload) navigation.navigate('Syncing', payload);
    else navigation.goBack();
  };

  const skip = () => {
    if (payload) navigation.navigate('Syncing', payload);
    else navigation.goBack();
  };

  const removeBot = async () => {
    await clearBotConfig();
    dispatch({ type: 'BOT_CONFIG', config: null });
    dispatch({ type: 'TOAST', text: 'বট সেটআপ সরানো হয়েছে — Saved Messages ব্যবহার হবে', kind: 'info' });
    if (!payload) navigation.goBack();
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 24, paddingBottom: insets.bottom + 20 }} keyboardShouldPersistTaps="handled">
        <IconBtn name="arrow-back" color={c.text} onPress={skip} style={{ marginLeft: -8 }} />
        <View style={{ alignItems: 'center', marginTop: 14 }}>
          <View style={{ width: 72, height: 72, borderRadius: 22, backgroundColor: c.accent + '22', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="paper-plane" size={32} color={c.accent} />
          </View>
          <Text style={{ color: c.text, fontSize: 24, fontWeight: '800', marginTop: 16, textAlign: 'center' }}>স্টোরেজ বট সেটআপ (একবার)</Text>
          <Text style={{ color: c.sub, fontSize: 13, textAlign: 'center', marginTop: 8, lineHeight: 20 }}>
            লগইন সম্পন্ন ✓ এখন ঠিক করুন ফাইল কোথায় জমা হবে।{'\n'}@BotFather-এর বট টোকেন দিন — একবার সেট করলেই হবে,{'\n'}প্রতিবার লগইনে আর চাইবে না।
          </Text>
        </View>

        {phase === 'token' ? (
          <>
            <TextInput
              value={token}
              onChangeText={setToken}
              placeholder="123456789:AAE…hDg"
              placeholderTextColor={c.sub + '90'}
              autoCapitalize="none"
              autoCorrect={false}
              style={{ marginTop: 22, minHeight: 54, borderRadius: 14, borderWidth: 1.4, borderColor: c.border, backgroundColor: c.inputBg, color: c.text, fontSize: 14, paddingHorizontal: 16, paddingVertical: 14, fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }) }}
            />
            {!!error && (
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, backgroundColor: c.danger + '18', borderWidth: 1, borderColor: c.danger + '50', borderRadius: 13, padding: 12 }}>
                <Ionicons name="alert-circle" size={17} color={c.danger} />
                <Text style={{ color: c.danger, fontSize: 12.5, flex: 1, lineHeight: 18 }}>টেলিগ্রাম: {error}</Text>
              </View>
            )}
            <PrimaryButton label={busy ? 'যাচাই হচ্ছে…' : 'বট যাচাই করুন'} icon="shield-checkmark" disabled={!token.trim() || busy} onPress={() => void verify()} style={{ marginTop: 18 }} />
          </>
        ) : (
          <>
            <View style={{ marginTop: 20, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Ionicons name="checkmark-circle" size={22} color={c.success} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontSize: 15, fontWeight: '700' }}>@{botName}</Text>
                <Text style={{ color: c.sub, fontSize: 12, marginTop: 2 }}>বট যাচাই সম্পন্ন</Text>
              </View>
            </View>
            <PrimaryButton label="টেলিগ্রামে খুলুন ও Start চাপুন" icon="open-outline" onPress={() => Linking.openURL(`https://t.me/${botName}?start=telecove`)} style={{ marginTop: 14 }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, borderRadius: 14, padding: 13 }}>
              {polling ? <ActivityIndicator color={c.accent} size="small" /> : <Ionicons name="checkmark-circle" size={18} color={c.success} />}
              <Text style={{ color: c.sub, fontSize: 12.5, flex: 1, lineHeight: 18 }}>
                {polling ? 'Start বার্তার অপেক্ষায়… চাপলেই চ্যাট শনাক্ত হবে' : `চ্যাট শনাক্ত: ${chatId}`}
              </Text>
            </View>
            <TextInput
              value={chatId}
              onChangeText={(t) => setChatId(t.replace(/[^0-9-]/g, ''))}
              placeholder="অথবা chat_id লিখুন"
              placeholderTextColor={c.sub + '90'}
              keyboardType="number-pad"
              style={{ marginTop: 12, height: 48, borderRadius: 13, borderWidth: 1.4, borderColor: c.border, backgroundColor: c.inputBg, color: c.text, fontSize: 14, paddingHorizontal: 14 }}
            />
            {!!error && <Text style={{ color: c.danger, fontSize: 12.5, marginTop: 10 }}>{error}</Text>}
            <PrimaryButton label="বট সেভ করুন" icon="save" disabled={!chatId} onPress={() => void save()} style={{ marginTop: 16 }} />
            {state.botConfig && (
              <GhostButton label="বট সেটআপ সরান (Saved Messages ব্যবহার হবে)" icon="trash" danger small onPress={() => void removeBot()} style={{ marginTop: 10 }} />
            )}
          </>
        )}
        <GhostButton label={payload ? 'স্কিপ — Saved Messages-এ জমা হবে' : 'ফিরে যান'} small onPress={skip} style={{ marginTop: 14 }} />
        <Text style={{ color: c.sub, fontSize: 11.5, textAlign: 'center', marginTop: 12, lineHeight: 17 }}>
          বট সেট করলে ফাইল যাবে বটের চ্যাটে (Bot API সীমা প্রযোজ্য);{'\n'}স্কিপ করলে আপনার Saved Messages-এ (MTProto, ২ GB/ফাইল)।
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}