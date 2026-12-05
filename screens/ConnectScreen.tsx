import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { DARK } from '../lib/theme';
import { DEFAULT_API_BASE, TgError, getMe, getUpdates } from '../lib/telegram';
import { directSendCode, directSignIn, directPassword } from '../lib/mtprotoDirect';
import { mtHealth, mtPassword, mtSendCode, mtSignIn } from '../lib/mtproto';
import { getApiCreds, setApiCreds } from '../lib/apiCreds';
import { BAKED_API_HASH, BAKED_API_ID, BAKED_BOT_API_BASE, BAKED_BOT_TOKEN, HAS_BAKED_CREDS } from '../lib/buildConfig';
import { friendlyTgError } from '../lib/tgErrors';
import { CodeBlock, GhostButton, IconBtn, PrimaryButton, SegmentedControl } from '../components/ui';

const c = DARK;

// ঐচ্ছিক ফলব্যাক: `EXPO_PUBLIC_MT_PROXY_URL` সেট থাকলে ফোন-লগইন Node প্রক্সি দিয়ে চলবে।
// না থাকলে (ডিফল্ট) অ্যাপের ভেতরেই GramJS + WebSocket MTProto ব্যবহার হয়।
const MT_PROXY = (process.env.EXPO_PUBLIC_MT_PROXY_URL || '').trim().replace(/\/$/, '');

interface BotInfo {
  botUsername: string;
  botName: string;
  token: string;
  apiBase: string;
}

export default function ConnectScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<'bot' | 'phone'>('phone');
  // bot mode
  const [phase, setPhase] = useState<'token' | 'link'>('token');
  const [token, setToken] = useState(BAKED_BOT_TOKEN);
  const [apiBase, setApiBase] = useState(BAKED_BOT_API_BASE || DEFAULT_API_BASE);
  const [advanced, setAdvanced] = useState(false);
  const [bot, setBot] = useState<BotInfo | null>(null);
  const [polling, setPolling] = useState(false);
  const [manualChat, setManualChat] = useState('');
  const [manualOpen, setManualOpen] = useState(false);
  // phone (MTProto) mode — বিল্ডে বেক করা থাকলে আগেই ভরা থাকে
  const [apiIdStr, setApiIdStr] = useState(BAKED_API_ID ? String(BAKED_API_ID) : '');
  const [apiHashStr, setApiHashStr] = useState(BAKED_API_HASH);
  const [credsSaved, setCredsSaved] = useState(HAS_BAKED_CREDS);
  const [showCreds, setShowCreds] = useState(!HAS_BAKED_CREDS);
  const [phone, setPhone] = useState('');
  const [pPhase, setPPhase] = useState<'phone' | 'code' | 'password'>('phone');
  const [code, setCode] = useState('');
  const [hash, setHash] = useState('');
  const [tempId, setTempId] = useState('');
  const [password, setPassword] = useState('');
  // shared
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    void getApiCreds().then((cr) => {
      if (cr) {
        setApiIdStr(String(cr.apiId));
        setApiHashStr(cr.apiHash);
        setCredsSaved(true);
        setShowCreds(false);
      } else if (HAS_BAKED_CREDS) {
        // বিল্ডে দেওয়া creds একবার SecureStore-এ বসিয়ে রাখি — Settings-এ "সেভ আছে" দেখাবে
        void setApiCreds({ apiId: BAKED_API_ID, apiHash: BAKED_API_HASH }).catch(() => {});
      }
    });
  }, []);
  const alive = useRef(true);
  const offset = useRef<number | undefined>(undefined);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const switchMode = (m: 'bot' | 'phone') => {
    setMode(m);
    setError('');
  };

  // ── bot flow ──
  const verify = async () => {
    setBusy(true);
    setError('');
    try {
      const cfg = { token: token.trim(), apiBase: apiBase.trim().replace(/\/$/, '') || DEFAULT_API_BASE };
      const me = await getMe(cfg);
      if (!me.username) throw new TgError('বটের ইউজারনেম নেই — BotFather-এ বট সেটআপ সম্পন্ন করুন', 400);
      setBot({ botUsername: me.username, botName: me.first_name, token: cfg.token, apiBase: cfg.apiBase });
      setPhase('link');
      setPolling(true);
      try {
        const last = await getUpdates(cfg, -1, 0);
        const msg = last?.[last.length - 1]?.message;
        if (msg?.chat?.type === 'private' && msg?.from?.id) {
          finishBot(msg.from, msg.chat.id, cfg);
          return;
        }
      } catch {
        // পুরনো আপডেট না থাকলে লাইভ পোলিং চলবে
      }
      poll(cfg);
    } catch (e: any) {
      setError(friendlyTgError(e, 'টেলিগ্রাম সার্ভারে পৌঁছানো যায়নি'));
    } finally {
      setBusy(false);
    }
  };

  const finishBot = (from: any, chatId: number, cfg: { token: string; apiBase: string }) => {
    if (!alive.current) return;
    setPolling(false);
    navigation.navigate('Syncing', {
      mode: 'bot',
      name: [from.first_name, from.last_name].filter(Boolean).join(' ') || 'টেলিগ্রাম ইউজার',
      username: from.username || '',
      userId: from.id,
      chatId,
      botUsername: bot?.botUsername || '',
      botToken: cfg.token,
      apiBase: cfg.apiBase,
    });
  };

  const poll = async (cfg: { token: string; apiBase: string }) => {
    while (alive.current && phaseRef.current === 'link') {
      try {
        const updates = await getUpdates(cfg, offset.current, 8);
        for (const u of updates) {
          offset.current = u.update_id + 1;
          const msg = u.message;
          if (msg?.chat?.type === 'private' && msg?.from?.id && !msg.from.is_bot) {
            finishBot(msg.from, msg.chat.id, cfg);
            return;
          }
        }
      } catch {
        await new Promise((r) => setTimeout(r, 2500));
      }
    }
  };

  const useManualChat = async () => {
    if (!bot || !manualChat.trim()) return;
    setBusy(true);
    setError('');
    try {
      const cfg = { token: bot.token, apiBase: bot.apiBase };
      const res = await fetch(`${cfg.apiBase}/bot${cfg.token}/getChat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: Number(manualChat.trim()) }),
      });
      const json = await res.json();
      if (!json.ok) throw new TgError(json.description || 'চ্যাট পাওয়া যায়নি', json.error_code || 400);
      finishBot({ id: json.result.id, first_name: json.result.first_name || 'টেলিগ্রাম ইউজার', last_name: json.result.last_name, username: json.result.username }, json.result.id, cfg);
    } catch (e: any) {
      setError(friendlyTgError(e, 'চ্যাট যাচাই ব্যর্থ'));
    } finally {
      setBusy(false);
    }
  };

  // ── phone / MTProto flow ──
  const finishMt = (
    user: { id: number; firstName: string; lastName?: string; username?: string },
    auth: { mode: 'direct' | 'mtproto'; sessionString?: string; sessionId?: string },
  ) => {
    if (!alive.current) return;
    navigation.navigate('BotSetup', { payload: {
      mode: auth.mode,
      apiId: Number(apiIdStr) || undefined,
      apiHash: apiHashStr.trim() || undefined,
      sessionString: auth.sessionString,
      sessionId: auth.sessionId,
      proxyUrl: auth.mode === 'mtproto' ? MT_PROXY : undefined,
      name: [user.firstName, user.lastName].filter(Boolean).join(' ') || 'টেলিগ্রাম ইউজার',
      username: user.username || '',
      userId: user.id,
      chatId: user.id,
      botUsername: '',
      botToken: '',
      apiBase: '',
    } });
  };

  const creds = () => ({ apiId: Number(apiIdStr), apiHash: apiHashStr.trim() });

  const sendCode = async () => {
    setBusy(true);
    setError('');
    try {
      // প্রক্সি মোডে api_id/api_hash প্রক্সি সার্ভারে থাকে; অ্যাপে বাধ্যতামূলক নয়
      if (!MT_PROXY) {
        const cr = creds();
        if (!cr.apiId || !cr.apiHash) throw new TgError('API আইডি ও হ্যাশ দিন (my.telegram.org)', 400);
        await setApiCreds(cr);
        setCredsSaved(true);
        setShowCreds(false);
      }
      if (MT_PROXY) {
        const h = await mtHealth(MT_PROXY);
        if (!h.mtproto || !h.configured) throw new TgError('প্রক্সিতে API_ID/API_HASH কনফিগার করা নেই', 500);
        const r = await mtSendCode(MT_PROXY, phone.trim());
        setHash(r.phoneCodeHash);
      } else {
        const r = await directSendCode(creds(), phone.trim());
        setHash(r.phoneCodeHash);
      }
      setCode('');
      setPPhase('code');
    } catch (e: any) {
      setError(friendlyTgError(e, 'কোড পাঠানো যায়নি'));
    } finally {
      setBusy(false);
    }
  };

  const signIn = async () => {
    setBusy(true);
    setError('');
    try {
      if (MT_PROXY) {
        const r = await mtSignIn(MT_PROXY, phone.trim(), code.trim(), hash);
        if ('passwordNeeded' in r) {
          setTempId(r.tempId);
          setPassword('');
          setPPhase('password');
        } else {
          finishMt(r.user, { mode: 'mtproto', sessionId: r.sessionId });
        }
      } else {
        const r = await directSignIn(creds(), phone.trim(), code.trim(), hash);
        if ('passwordNeeded' in r) {
          setTempId(r.tempId);
          setPassword('');
          setPPhase('password');
        } else {
          finishMt(r.user, { mode: 'direct', sessionString: r.sessionString });
        }
      }
    } catch (e: any) {
      setError(friendlyTgError(e, 'কোড যাচাই ব্যর্থ'));
    } finally {
      setBusy(false);
    }
  };

  const submitPassword = async () => {
    setBusy(true);
    setError('');
    try {
      if (MT_PROXY) {
        const r = await mtPassword(MT_PROXY, tempId, password);
        finishMt(r.user, { mode: 'mtproto', sessionId: r.sessionId });
      } else {
        const r = await directPassword(creds(), tempId, password);
        finishMt(r.user, { mode: 'direct', sessionString: r.sessionString });
      }
    } catch (e: any) {
      setError(friendlyTgError(e, 'পাসওয়ার্ড যাচাই ব্যর্থ'));
    } finally {
      setBusy(false);
    }
  };

  const errorBox = !!error && (
    <View style={{ flexDirection: 'row', gap: 8, marginTop: 14, backgroundColor: c.danger + '18', borderWidth: 1, borderColor: c.danger + '50', borderRadius: 13, padding: 12 }}>
      <Ionicons name="alert-circle" size={17} color={c.danger} />
      <Text style={{ color: c.danger, fontSize: 12.5, flex: 1, lineHeight: 18 }}>টেলিগ্রাম: {error}</Text>
    </View>
  );

  const inputStyle = { marginTop: 14, height: 52, borderRadius: 14, borderWidth: 1.4, borderColor: c.border, backgroundColor: c.inputBg, color: c.text, fontSize: 15, fontWeight: '600' as const, paddingHorizontal: 16 };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 24, paddingBottom: insets.bottom + 20 }} keyboardShouldPersistTaps="handled">
        <IconBtn name="arrow-back" color={c.text} onPress={() => navigation.goBack()} style={{ marginLeft: -8 }} />
        <View style={{ marginTop: 12 }}>
          <SegmentedControl
            options={[{ value: 'phone', label: '📱 ফোন নম্বর' }, { value: 'bot', label: '🤖 বট টোকেন' }]}
            value={mode}
            onChange={switchMode}
          />
        </View>

        {mode === 'bot' ? (
          phase === 'token' ? (
            <>
              <View style={{ alignItems: 'center', marginTop: 18 }}>
                <View style={{ width: 72, height: 72, borderRadius: 22, backgroundColor: c.accent + '22', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="key" size={32} color={c.accent} />
                </View>
                <Text style={{ color: c.text, fontSize: 24, fontWeight: '800', marginTop: 16, textAlign: 'center' }}>টেলিগ্রাম বট টোকেন দিন</Text>
                <Text style={{ color: c.sub, fontSize: 13, textAlign: 'center', marginTop: 8, lineHeight: 20 }}>
                  টেলিগ্রামে @BotFather খুলে /newbot লিখুন —{'\n'}পাওয়া টোকেনটি এখানে বসান। এটাই আপনার{'\n'}আসল টেলিগ্রাম ক্লাউডের চাবি।
                </Text>
              </View>
              <TextInput
                value={token}
                onChangeText={setToken}
                placeholder="123456789:AAE…hDg"
                placeholderTextColor={c.sub + '90'}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="done"
                style={[inputStyle, { minHeight: 54, height: undefined, paddingVertical: 14, fontSize: 14, fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }) }]}
              />
              <Pressable onPress={() => setAdvanced((a) => !a)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14 }}>
                <Ionicons name={(advanced ? 'chevron-up' : 'chevron-down') as any} size={14} color={c.accent} />
                <Text style={{ color: c.accent, fontSize: 12.5, fontWeight: '700' }}>অ্যাডভান্সড: নিজের Local Bot API Server</Text>
              </Pressable>
              {advanced && (
                <TextInput value={apiBase} onChangeText={setApiBase} placeholder={DEFAULT_API_BASE} placeholderTextColor={c.sub + '90'} autoCapitalize="none" autoCorrect={false} style={[inputStyle, { height: 48, fontSize: 13 }]} />
              )}
              {errorBox}
              <PrimaryButton label={busy ? 'টেলিগ্রামে যাচাই হচ্ছে…' : 'বট যাচাই করুন'} icon="shield-checkmark" disabled={!token.trim() || busy} onPress={verify} style={{ marginTop: 20 }} />
              <Text style={{ color: c.sub, fontSize: 11.5, textAlign: 'center', marginTop: 12, lineHeight: 17 }}>
                টোকেন শুধু এই ডিভাইসে সেভ হয় — কোনো থার্ড-পার্টি সার্ভারে যায় না।{'\n'}সব কল সরাসরি api.telegram.org-এ যায়।
              </Text>
            </>
          ) : (
            <>
              <View style={{ alignItems: 'center', marginTop: 18 }}>
                <View style={{ width: 72, height: 72, borderRadius: 22, backgroundColor: c.success + '22', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="checkmark-circle" size={32} color={c.success} />
                </View>
                <Text style={{ color: c.text, fontSize: 24, fontWeight: '800', marginTop: 16, textAlign: 'center' }}>টেলিগ্রামে Start চাপুন</Text>
                <Text style={{ color: c.sub, fontSize: 13, textAlign: 'center', marginTop: 8, lineHeight: 20 }}>
                  বট যাচাই সম্পন্ন ✓ এখন টেলিগ্রাম খুলে বটের সাথে{'\n'}চ্যাট শুরু করলেই আপনার আসল অ্যাকাউন্ট যুক্ত হবে
                </Text>
              </View>
              <View style={{ marginTop: 20, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c.accent + '22', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="paper-plane" size={20} color={c.accent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.text, fontSize: 15, fontWeight: '700' }}>{bot?.botName}</Text>
                  <Text style={{ color: c.sub, fontSize: 12, marginTop: 2 }}>@{bot?.botUsername}</Text>
                </View>
                <Ionicons name="checkmark-circle" size={20} color={c.success} />
              </View>
              <PrimaryButton label="টেলিগ্রামে খুলুন ও Start চাপুন" icon="open-outline" onPress={() => Linking.openURL(`https://t.me/${bot?.botUsername}?start=telecove`)} style={{ marginTop: 16 }} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, borderRadius: 14, padding: 13 }}>
                {polling ? <ActivityIndicator color={c.accent} size="small" /> : <Ionicons name="checkmark-circle" size={18} color={c.success} />}
                <Text style={{ color: c.sub, fontSize: 12.5, flex: 1, lineHeight: 18 }}>
                  {polling ? 'আপনার Start বার্তার অপেক্ষায়… টেলিগ্রামে বট খুলে Start চাপলেই এগিয়ে যাবে' : 'অ্যাকাউন্ট শনাক্ত হয়েছে ✓'}
                </Text>
              </View>
              {errorBox}
              <Pressable onPress={() => setManualOpen((m) => !m)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 16 }}>
                <Ionicons name={(manualOpen ? 'chevron-up' : 'chevron-down') as any} size={14} color={c.accent} />
                <Text style={{ color: c.accent, fontSize: 12.5, fontWeight: '700' }}>Start বার্তা ধরা পড়ছে না? chat_id দিন</Text>
              </Pressable>
              {manualOpen && (
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                  <TextInput
                    value={manualChat}
                    onChangeText={(t) => setManualChat(t.replace(/[^0-9-]/g, ''))}
                    placeholder="আপনার chat_id (সংখ্যা)"
                    placeholderTextColor={c.sub + '90'}
                    keyboardType="number-pad"
                    style={[inputStyle, { flex: 1, marginTop: 0, height: 48, fontSize: 14 }]}
                  />
                  <GhostButton label="যাচাই" small onPress={useManualChat} disabled={!manualChat.trim() || busy} />
                </View>
              )}
            </>
          )
        ) : (
          <>
            <View style={{ alignItems: 'center', marginTop: 18 }}>
              <View style={{ width: 72, height: 72, borderRadius: 22, backgroundColor: '#9C6ADE22', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="phone-portrait" size={32} color="#9C6ADE" />
              </View>
              <Text style={{ color: c.text, fontSize: 24, fontWeight: '800', marginTop: 16, textAlign: 'center' }}>
                {pPhase === 'phone' ? 'ফোন নম্বর দিয়ে লগইন' : pPhase === 'code' ? 'টেলিগ্রাম কোড দিন' : 'দুই ধাপের পাসওয়ার্ড'}
              </Text>
              <Text style={{ color: c.sub, fontSize: 13, textAlign: 'center', marginTop: 8, lineHeight: 20 }}>
                {pPhase === 'phone'
                  ? 'আসল MTProto লগইন — কোড যাবে আপনার টেলিগ্রাম অ্যাপে/SMS-এ। কোনো সার্ভার/প্রক্সি লাগে না।'
                  : pPhase === 'code'
                    ? `+${phone.replace(/^\+/, '')} নম্বরে টেলিগ্রাম থেকে কোড পাঠানো হয়েছে`
                    : 'অ্যাকাউন্টে 2FA চালু আছে — ক্লাউড পাসওয়ার্ডটি দিন'}
              </Text>
            </View>

            {pPhase === 'phone' && (
              <>
                {credsSaved && !showCreds ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, backgroundColor: c.success + '14', borderWidth: 1, borderColor: c.success + '40', borderRadius: 13, padding: 10 }}>
                    <Ionicons name="checkmark-circle" size={16} color={c.success} />
                    <Text style={{ color: c.text, fontSize: 12, fontWeight: '600', flex: 1 }}>API আইডি/হ্যাশ সেভ আছে — আর সেটআপ লাগবে না</Text>
                    <Pressable onPress={() => setShowCreds(true)}>
                      <Text style={{ color: c.accent, fontSize: 11.5, fontWeight: '700' }}>বদলান</Text>
                    </Pressable>
                  </View>
                ) : (
                  <View style={{ marginTop: 14, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, borderRadius: 14, padding: 12 }}>
                    <Text style={{ color: c.text, fontSize: 12.5, fontWeight: '700' }}>API আইডি ও হ্যাশ (একবার দিলেই সেভ থাকবে)</Text>
                    <Text style={{ color: c.sub, fontSize: 11, marginTop: 4, lineHeight: 16 }}>my.telegram.org → API development tools থেকে নিন। একবার দিলে অ্যাপ ক্যাপচার করে রাখবে — প্রক্সি বা অন্য সেটআপ লাগবে না।</Text>
                    <TextInput value={apiIdStr} onChangeText={(t) => setApiIdStr(t.replace(/\D/g, ''))} placeholder="API আইডি (সংখ্যা)" placeholderTextColor={c.sub + '90'} keyboardType="number-pad" style={[inputStyle, { marginTop: 10, height: 46, fontSize: 14 }]} />
                    <TextInput value={apiHashStr} onChangeText={setApiHashStr} placeholder="API হ্যাশ" placeholderTextColor={c.sub + '90'} autoCapitalize="none" autoCorrect={false} style={[inputStyle, { marginTop: 8, height: 46, fontSize: 13 }]} />
                  </View>
                )}
                <TextInput
                  value={phone}
                  onChangeText={(t) => setPhone(t.replace(/[^\d+]/g, ''))}
                  placeholder="+8801XXXXXXXXX"
                  placeholderTextColor={c.sub + '90'}
                  keyboardType="phone-pad"
                  returnKeyType="done"
                  style={inputStyle}
                />
              </>
            )}
            {pPhase === 'code' && (
              <TextInput
                value={code}
                onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
                placeholder="৬-সংখ্যার কোড"
                placeholderTextColor={c.sub + '90'}
                keyboardType="number-pad"
                returnKeyType="done"
                autoFocus
                style={[inputStyle, { letterSpacing: 6, fontSize: 20, textAlign: 'center' }]}
              />
            )}
            {pPhase === 'password' && (
              <>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="ক্লাউড পাসওয়ার্ড (2FA)"
                  placeholderTextColor={c.sub + '90'}
                  secureTextEntry
                  returnKeyType="done"
                  autoFocus
                  style={inputStyle}
                />
                <Text style={{ color: c.sub, fontSize: 11, marginTop: 8, lineHeight: 16 }}>
                  যাচাইে ৫-১০ সেকেন্ড লাগতে পারে (ফোনেই PBKDF2 চলে) — স্ক্রিন আটকে গেছে ভেবে বন্ধ করবেন না।
                </Text>
              </>
            )}
            {errorBox}
            <PrimaryButton
              label={busy ? (pPhase === 'password' ? 'পাসওয়ার্ড যাচাই হচ্ছে… (একটু অপেক্ষা করুন)' : 'টেলিগ্রামে যাচাই হচ্ছে…') : pPhase === 'phone' ? 'কোড পাঠান' : pPhase === 'code' ? 'কোড যাচাই করুন' : 'লগইন সম্পন্ন করুন'}
              icon={pPhase === 'password' ? 'lock-closed' : 'paper-plane'}
              disabled={busy || (pPhase === 'phone' ? phone.trim().length < 8 : pPhase === 'code' ? code.length < 5 : !password)}
              onPress={pPhase === 'phone' ? sendCode : pPhase === 'code' ? signIn : submitPassword}
              style={{ marginTop: 20 }}
            />
            {pPhase !== 'phone' && (
              <GhostButton label="আবার কোড পাঠান" small onPress={() => { setPPhase('phone'); setError(''); }} style={{ marginTop: 10 }} />
            )}
            <Text style={{ color: c.sub, fontSize: 11.5, textAlign: 'center', marginTop: 12, lineHeight: 17 }}>
              MTProto পথে ফাইল জমা হয় আপনার Saved Messages-এ{'\n'}(২ GB/ফাইল, আনলিমিটেড স্টোরেজ) — সবই অ্যাপের ভেতরেই চলে
            </Text>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}