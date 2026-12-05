import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import Ionicons from '@expo/vector-icons/Ionicons';
import QRCode from 'react-native-qrcode-svg';
import { useApp, useTheme } from '../state/AppContext';
import { decodeTransfer, encodeTransfer, verifyTransfer, type TransferPayload } from '../lib/sessionTransfer';
import { setApiCreds } from '../lib/apiCreds';
import { setBotConfig } from '../lib/botConfig';
import { friendlyTgError } from '../lib/tgErrors';
import { AppHeader, Card, ConfirmModal, GhostButton, PrimaryButton, Screen, SegmentedControl } from '../components/ui';

// ─── অন্য ডিভাইসে লগইন হস্তান্তর ───
// ফোন A: লগইন করা সেশন → QR/কোড। ফোন B: কোড পেস্ট → যাচাই → সরাসরি লগইন (কোড/2FA লাগে না)।

const MODE_LABEL: Record<string, string> = {
  bot: 'বট টোকেন',
  direct: 'ফোন (MTProto)',
  mtproto: 'MTProto প্রক্সি',
};

export default function SessionTransferScreen({ navigation }: any) {
  const c = useTheme();
  const { state, dispatch } = useApp();
  const session = state.session;
  const [tab, setTab] = useState<'share' | 'import'>('share');
  const [code, setCode] = useState('');
  const [inCode, setInCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState<TransferPayload | null>(null);

  const generate = () => {
    setError('');
    if (!session) return;
    try {
      setCode(encodeTransfer(session, state.botConfig));
    } catch (e) {
      setError(friendlyTgError(e, 'কোড তৈরি করা যায়নি'));
    }
  };

  const copyCode = async () => {
    if (!code) return;
    await Clipboard.setStringAsync(code);
    dispatch({ type: 'TOAST', text: 'কোড কপি হয়েছে — অন্য ফোনে পেস্ট করুন', kind: 'success' });
  };

  const pasteCode = async () => {
    const t = await Clipboard.getStringAsync();
    if (t) {
      setInCode(t);
      setError('');
    }
  };

  const startImport = () => {
    setError('');
    try {
      setConfirm(decodeTransfer(inCode));
    } catch (e) {
      setError(friendlyTgError(e, 'কোডটি পড়া যায়নি'));
    }
  };

  const doImport = async () => {
    if (!confirm) return;
    const payload = confirm;
    setConfirm(null);
    setBusy(true);
    setError('');
    try {
      const r = await verifyTransfer(payload);
      if (r.botConfig) {
        await setBotConfig(r.botConfig);
        dispatch({ type: 'BOT_CONFIG', config: r.botConfig });
      }
      if (r.session.mode === 'direct' && r.session.apiId && r.session.apiHash) {
        await setApiCreds({ apiId: r.session.apiId, apiHash: r.session.apiHash });
      }
      dispatch({ type: 'LOGIN', session: r.session });
      dispatch({ type: 'TOAST', text: 'লগইন হস্তান্তর সফল — এই ডিভাইস প্রস্তুত', kind: 'success', ttl: 4 });
    } catch (e) {
      setError(friendlyTgError(e, 'লগইন হস্তান্তর ব্যর্থ'));
    } finally {
      setBusy(false);
    }
  };

  const mode = session?.mode || 'bot';
  const qrTooLong = code.length > 1800;

  return (
    <Screen>
      <AppHeader title="নতুন ডিভাইসে লগইন" subtitle="QR/কোড দিয়ে সেশন হস্তান্তর" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <SegmentedControl
          options={[{ value: 'share', label: '📤 এই ফোন থেকে' }, { value: 'import', label: '📥 এই ফোনে আনুন' }]}
          value={tab}
          onChange={(v) => { setTab(v); setError(''); }}
        />

        {tab === 'share' ? (
          <>
            <Card style={{ marginTop: 16 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c.accent + '22', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="phone-portrait" size={20} color={c.accent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.text, fontSize: 15, fontWeight: '800' }}>{session?.name || 'লগইন নেই'}</Text>
                  <Text style={{ color: c.sub, fontSize: 12, marginTop: 2 }}>
                    {MODE_LABEL[mode]} • চ্যাট {session?.chatId || '—'}
                  </Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 14, backgroundColor: c.warning + '14', borderWidth: 1, borderColor: c.warning + '40', borderRadius: 12, padding: 11 }}>
                <Ionicons name="warning" size={16} color={c.warning} />
                <Text style={{ color: c.text, fontSize: 11.5, lineHeight: 17, flex: 1 }}>
                  এই কোড = আপনার টেলিগ্রাম অ্যাকাউন্টের সম্পূর্ণ চাবি। যার হাতে পড়বে সে-ও ঢুকতে পারবে। শুধু নিজের অন্য ফোনে ব্যবহার করুন; কাজ শেষে কোড মুছে ফেলুন।
                </Text>
              </View>
              <PrimaryButton label={code ? 'নতুন কোড তৈরি করুন' : 'কোড ও QR তৈরি করুন'} icon="qr-code" onPress={generate} style={{ marginTop: 14 }} />
            </Card>

            {!!code && (
              <>
                <Card style={{ marginTop: 14, alignItems: 'center' }}>
                  {qrTooLong ? (
                    <Text style={{ color: c.sub, fontSize: 12, textAlign: 'center', lineHeight: 18 }}>
                      কোডটি QR-এর জন্য বেশি বড় — নিচের লেখাটি কপি করে অন্য ফোনে পাঠান।
                    </Text>
                  ) : (
                    <View style={{ backgroundColor: '#fff', padding: 14, borderRadius: 16 }}>
                      <QRCode value={code} size={220} backgroundColor="#fff" color="#0E1621" ecl="M" />
                    </View>
                  )}
                  <Text style={{ color: c.sub, fontSize: 11.5, textAlign: 'center', marginTop: 12, lineHeight: 17 }}>
                    ফোন B-তে TeleCove → সেটিংস → “নতুন ডিভাইসে লগইন” → “এই ফোনে আনুন” → কোড পেস্ট করুন।{'\n'}
                    QR হলে ফোনের ক্যামেরা/QR অ্যাপ দিয়ে স্ক্যান করে লেখাটি কপি করুন।
                  </Text>
                </Card>

                <Card style={{ marginTop: 14 }}>
                  <Text style={{ color: c.text, fontSize: 12.5, fontWeight: '700', marginBottom: 8 }}>কোড (কপি করে পাঠান)</Text>
                  <View style={{ backgroundColor: c.codeBg, borderRadius: 12, borderWidth: 1, borderColor: c.border, padding: 12 }}>
                    <Text selectable numberOfLines={6} style={{ color: '#9FD3F5', fontSize: 10.5, lineHeight: 16, fontFamily: 'monospace' }}>
                      {code}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                    <GhostButton label="কপি করুন" icon="copy-outline" small onPress={() => void copyCode()} style={{ flex: 1 }} />
                    <GhostButton label="লুকান" icon="eye-off-outline" small onPress={() => setCode('')} style={{ flex: 1 }} />
                  </View>
                </Card>
              </>
            )}
            {!!error && <Text style={{ color: c.danger, fontSize: 12.5, marginTop: 12, lineHeight: 18 }}>{error}</Text>}
          </>
        ) : (
          <>
            <Card style={{ marginTop: 16 }}>
              <Text style={{ color: c.text, fontSize: 15, fontWeight: '800' }}>কোড পেস্ট করুন</Text>
              <Text style={{ color: c.sub, fontSize: 11.5, lineHeight: 17, marginTop: 6 }}>
                ফোন A-তে তৈরি কোডটি এখানে বসান। যাচাই সফল হলে এই ফোনে সরাসরি লগইন হয়ে যাবে — Telegram কোড/2FA লাগবে না।
              </Text>
              <TextInput
                value={inCode}
                onChangeText={(t) => { setInCode(t); setError(''); }}
                placeholder="TELECOVE1.…"
                placeholderTextColor={c.sub + '90'}
                multiline
                autoCapitalize="none"
                autoCorrect={false}
                style={{ marginTop: 12, minHeight: 120, borderRadius: 13, borderWidth: 1.4, borderColor: c.border, backgroundColor: c.inputBg, color: c.text, fontSize: 11, lineHeight: 16, padding: 12, textAlignVertical: 'top', fontFamily: 'monospace' }}
              />
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                <GhostButton label="পেস্ট" icon="clipboard-outline" small onPress={() => void pasteCode()} style={{ flex: 1 }} />
                <GhostButton label="মুছুন" icon="trash-outline" small onPress={() => { setInCode(''); setError(''); }} style={{ flex: 1 }} />
              </View>
              {!!error && (
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, backgroundColor: c.danger + '18', borderWidth: 1, borderColor: c.danger + '50', borderRadius: 12, padding: 11 }}>
                  <Ionicons name="alert-circle" size={16} color={c.danger} />
                  <Text style={{ color: c.danger, fontSize: 12, flex: 1, lineHeight: 18 }}>{error}</Text>
                </View>
              )}
              <PrimaryButton
                label={busy ? 'সেশন যাচাই হচ্ছে…' : 'যাচাই করে লগইন করুন'}
                icon="log-in-outline"
                disabled={!inCode.trim() || busy}
                onPress={startImport}
                style={{ marginTop: 16 }}
              />
              {busy && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
                  <ActivityIndicator color={c.accent} size="small" />
                  <Text style={{ color: c.sub, fontSize: 11.5 }}>টেলিগ্রামের সাথে যাচাই চলছে — অপেক্ষা করুন</Text>
                </View>
              )}
            </Card>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 14, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, borderRadius: 14, padding: 12 }}>
              <Ionicons name="shield-checkmark" size={16} color={c.success} />
              <Text style={{ color: c.sub, fontSize: 11.5, lineHeight: 17, flex: 1 }}>
                কোড শুধু নিজের ডিভাইসে ব্যবহার করুন। হস্তান্তরের পর পুরোনো ফোন থেকে Telegram → Settings → Devices-এ গিয়ে নতুন সেশনটি দেখতে ও যেকোনো সময় বাতিল করতে পারবেন।
              </Text>
            </View>
          </>
        )}
      </ScrollView>

      <ConfirmModal
        visible={confirm !== null}
        title="এই ফোনে লগইন আনবেন?"
        message={
          confirm
            ? `কোডে পাওয়া গেছে: ${MODE_LABEL[confirm.mode] || confirm.mode}${confirm.name ? ` • ${confirm.name}` : ''}. এই ফোনে এখন থাকা সেশন বদলে যাবে।`
            : ''
        }
        confirmLabel={busy ? 'অপেক্ষা করুন…' : 'যাচাই করে লগইন'}
        onConfirm={() => void doImport()}
        onCancel={() => setConfirm(null)}
      />
    </Screen>
  );
}
