import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useApp, useTheme } from '../state/AppContext';
import { verifyPin, recordPinFail, resetPinFail, pinCooldown, verifyRecoveryCode, setPin as savePin, generateRecoveryCode, setRecoveryCode } from '../lib/appLock';
import { biometricSupported, biometricLabel, authenticateBiometric } from '../lib/biometric';
import { CodeBlock, GhostButton, PrimaryButton } from './ui';

export function LockScreen() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { state, dispatch } = useApp();
  const [bioOk, setBioOk] = useState(false);
  const [bioLabel, setBioLabel] = useState('বায়োমেট্রিক');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [cool, setCool] = useState(0);
  const [mode, setMode] = useState<'pin' | 'recover' | 'recover-done'>('pin');
  const [recCode, setRecCode] = useState('');
  const [newPin, setNewPin] = useState('');
  const [newPin2, setNewPin2] = useState('');
  const [recErr, setRecErr] = useState('');
  const [newRecovery, setNewRecovery] = useState('');

  const doRecover = async () => {
    setRecErr('');
    if (!(await verifyRecoveryCode(recCode))) {
      setRecErr('ভুল রিকভারি কোড');
      return;
    }
    if (!/^\d{4,6}$/.test(newPin)) {
      setRecErr('নতুন PIN ৪-৬ সংখ্যার হতে হবে');
      return;
    }
    if (newPin !== newPin2) {
      setRecErr('PIN দুটি মিলছে না');
      return;
    }
    await savePin(newPin);
    const rec = generateRecoveryCode();
    await setRecoveryCode(rec);
    setNewRecovery(rec);
    setMode('recover-done');
  };

  useEffect(() => {
    void pinCooldown().then(setCool);
  }, []);

  useEffect(() => {
    if (!state.settings.biometric) return;
    let alive = true;
    void biometricSupported().then((ok) => {
      if (!alive) return;
      setBioOk(ok);
      if (ok) void biometricLabel().then((l) => alive && setBioLabel(l));
    });
    return () => {
      alive = false;
    };
  }, [state.settings.biometric]);

  const tryBio = async () => {
    const ok = await authenticateBiometric();
    if (ok) {
      await resetPinFail();
      dispatch({ type: 'UNLOCK' });
    } else {
      setError('বায়োমেট্রিক ব্যর্থ — PIN ব্যবহার করুন');
    }
  };

  useEffect(() => {
    if (bioOk) void tryBio();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bioOk]);

  useEffect(() => {
    if (cool <= 0) return;
    const t = setTimeout(() => setCool((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [cool]);

  const unlock = async () => {
    if (cool > 0) return;
    setBusy(true);
    setError('');
    const ok = await verifyPin(pin);
    setBusy(false);
    if (ok) {
      await resetPinFail();
      setPin('');
      dispatch({ type: 'UNLOCK' });
    } else {
      const secs = await recordPinFail();
      const left = await pinCooldown();
      setCool(left);
      setError(left > 0 ? `অনেকবার ভুল PIN — ${left} সেকেন্ড অপেক্ষা করুন` : secs > 0 ? `ভুল PIN — ${secs} সেকেন্ড কুলডাউন` : 'ভুল PIN — আবার চেষ্টা করুন');
      setPin('');
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.bg, zIndex: 1000 }}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, paddingTop: insets.top + 24 }}>
        <View style={{ width: 72, height: 72, borderRadius: 22, backgroundColor: c.accent + '22', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="lock-closed" size={32} color={c.accent} />
        </View>
        <Text style={{ color: c.text, fontSize: 22, fontWeight: '800', marginTop: 16 }}>
          {mode === 'pin' ? 'টেলিকোভ লকড' : mode === 'recover' ? 'PIN রিসেট' : 'নতুন রিকভারি কোড'}
        </Text>
        <Text style={{ color: c.sub, fontSize: 13, marginTop: 6, textAlign: 'center', lineHeight: 19 }}>
          {mode === 'pin' ? 'চালিয়ে যেতে আপনার PIN দিন' : mode === 'recover' ? 'রিকভারি কোড ও নতুন PIN দিন' : 'একবারই দেখানো হচ্ছে — সংরক্ষণ করুন'}
        </Text>
        {mode === 'recover' && (
          <View style={{ width: '100%', maxWidth: 280, marginTop: 18 }}>
            <TextInput value={recCode} onChangeText={setRecCode} placeholder="রিকভারি কোড (XXXX-XXXX-XXXX)" placeholderTextColor={c.sub + '90'} autoCapitalize="characters" autoCorrect={false} style={{ height: 48, borderRadius: 13, borderWidth: 1.4, borderColor: c.border, backgroundColor: c.inputBg, color: c.text, fontSize: 13, paddingHorizontal: 12, textAlign: 'center' }} />
            <TextInput value={newPin} onChangeText={(t) => setNewPin(t.replace(/\D/g, '').slice(0, 6))} placeholder="নতুন PIN" placeholderTextColor={c.sub + '90'} keyboardType="number-pad" secureTextEntry style={{ marginTop: 10, height: 48, borderRadius: 13, borderWidth: 1.4, borderColor: c.border, backgroundColor: c.inputBg, color: c.text, fontSize: 16, letterSpacing: 4, textAlign: 'center' }} />
            <TextInput value={newPin2} onChangeText={(t) => setNewPin2(t.replace(/\D/g, '').slice(0, 6))} placeholder="নতুন PIN আবার" placeholderTextColor={c.sub + '90'} keyboardType="number-pad" secureTextEntry style={{ marginTop: 10, height: 48, borderRadius: 13, borderWidth: 1.4, borderColor: c.border, backgroundColor: c.inputBg, color: c.text, fontSize: 16, letterSpacing: 4, textAlign: 'center' }} />
            {!!recErr && <Text style={{ color: c.danger, fontSize: 12.5, marginTop: 8, textAlign: 'center' }}>{recErr}</Text>}
            <PrimaryButton label="রিসেট করুন" icon="refresh" disabled={!recCode || newPin.length < 4} onPress={() => void doRecover()} style={{ marginTop: 14 }} />
            <GhostButton label="PIN মনে আছে — ফিরে যান" small onPress={() => setMode('pin')} style={{ marginTop: 10 }} />
          </View>
        )}
        {mode === 'recover-done' && (
          <View style={{ width: '100%', maxWidth: 300, marginTop: 18 }}>
            <CodeBlock code={newRecovery} />
            <Text style={{ color: c.sub, fontSize: 11.5, marginTop: 10, lineHeight: 17, textAlign: 'center' }}>পুরনো কোড আর কাজ করবে না। নতুন কোড নিরাপদে সংরক্ষণ করুন।</Text>
            <PrimaryButton label="সংরক্ষণ করেছি — আনলক" icon="lock-open" onPress={async () => { await resetPinFail(); dispatch({ type: 'UNLOCK' }); }} style={{ marginTop: 14 }} />
          </View>
        )}
        {mode === 'pin' && (
        <>
        <TextInput
          value={pin}
          onChangeText={(t) => setPin(t.replace(/\D/g, '').slice(0, 6))}
          placeholder="••••"
          placeholderTextColor={c.sub + '90'}
          keyboardType="number-pad"
          secureTextEntry
          autoFocus
          maxLength={6}
          returnKeyType="done"
          onSubmitEditing={() => void unlock()}
          style={{ marginTop: 24, width: 200, height: 54, borderRadius: 14, borderWidth: 1.4, borderColor: error ? c.danger + '80' : c.border, backgroundColor: c.inputBg, color: c.text, fontSize: 22, letterSpacing: 8, textAlign: 'center' }}
        />
        {!!error && <Text style={{ color: c.danger, fontSize: 12.5, marginTop: 10 }}>{error}</Text>}
        <PrimaryButton label={cool > 0 ? `অপেক্ষা ${cool}s` : busy ? 'যাচাই হচ্ছে…' : 'আনলক করুন'} icon="lock-open" disabled={pin.length < 4 || busy || cool > 0} onPress={() => void unlock()} style={{ marginTop: 20, width: 200 }} />
        </>
        )}
        {mode === 'pin' && bioOk && <GhostButton label={`${bioLabel} দিয়ে আনলক`} icon="finger-print" onPress={() => void tryBio()} style={{ marginTop: 10, width: 200 }} />}
        {mode === 'pin' && (
          <Pressable onPress={() => setMode('recover')} style={{ marginTop: 14 }}>
            <Text style={{ color: c.accent, fontSize: 12.5, fontWeight: '700' }}>PIN ভুলে গেছেন? রিকভারি কোড দিয়ে রিসেট</Text>
          </Pressable>
        )}
        <Text style={{ color: c.sub, fontSize: 11, marginTop: 18, textAlign: 'center', lineHeight: 16 }}>PIN ভুলে গেলে অ্যাপ ডেটা রিসেট ছাড়া উপায় নেই —{'\n'}PIN শুধু এই ডিভাইসে হ্যাশ আকারে সেভ থাকে</Text>
      </View>
    </KeyboardAvoidingView>
  );
}