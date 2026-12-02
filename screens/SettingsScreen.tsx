import React, { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useApp, useStats, useTheme } from '../state/AppContext';
import { formatBytes, formatDate } from '../lib/format';
import { TELEGRAM_LIMITS } from '../lib/telegram';
import { exportIndex, pickIndex } from '../lib/indexBackup';
import { destSupported, pickDest, getDestName } from '../lib/restoreDest';
import { AppHeader, Avatar, Card, Chip, ConfirmModal, GhostButton, IconBtn, Screen, SectionTitle, SegmentedControl, SettingRow } from '../components/ui';

export default function SettingsScreen({ navigation }: any) {
  const c = useTheme();
  const { state, dispatch, pickAndQueue, refreshIndex } = useApp();
  const stats = useStats();
  const session = state.session!;
  const [editOpen, setEditOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState(session.name);
  const [apiOpen, setApiOpen] = useState(false);
  const [apiDraft, setApiDraft] = useState(state.settings.apiBase);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmReconnect, setConfirmReconnect] = useState(false);
  const [ignoreDraft, setIgnoreDraft] = useState('');
  const [destName, setDestName] = useState<string | null>(null);

  useEffect(() => {
    void getDestName().then(setDestName);
  }, []);

  const toggleNotifications = async (v: boolean) => {
    if (v && Platform.OS === 'web' && typeof Notification !== 'undefined' && Notification.permission !== 'granted') {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        dispatch({ type: 'TOAST', text: 'ব্রাউজার নোটিফিকেশন অনুমতি দেয়নি', kind: 'info' });
        dispatch({ type: 'UPDATE_SETTINGS', patch: { notifications: false } });
        return;
      }
    }
    dispatch({ type: 'UPDATE_SETTINGS', patch: { notifications: v } });
  };

  const doExport = async () => {
    try {
      await exportIndex(state);
      dispatch({ type: 'TOAST', text: 'ইনডেক্স JSON সেভ/শেয়ার হয়েছে', kind: 'success' });
    } catch (e: any) {
      dispatch({ type: 'TOAST', text: `এক্সপোর্ট ব্যর্থ: ${e?.message || 'অজানা ত্রুটি'}`, kind: 'error' });
    }
  };

  const doImport = async () => {
    try {
      const p = await pickIndex();
      if (!p) return;
      dispatch({ type: 'IMPORT_INDEX', payload: { cloud: p.cloud || [], sources: p.sources || [], deletedIds: p.deletedIds || [] } });
    } catch (e: any) {
      dispatch({ type: 'TOAST', text: `ইমপোর্ট ব্যর্থ: ${e?.message || 'ফাইল পড়া যায়নি'}`, kind: 'error', ttl: 4 });
    }
  };

  return (
    <Screen>
      <AppHeader title="সেটিংস" subtitle="অ্যাকাউন্ট, থিম ও ডেভেলপার অপশন" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        {/* প্রোফাইল */}
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Avatar name={session.name} color={session.color} size={56} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ color: c.text, fontSize: 17, fontWeight: '800', flexShrink: 1 }} numberOfLines={1}>{session.name}</Text>
              <IconBtn name="create-outline" size={16} color={c.accent} onPress={() => { setNameDraft(session.name); setEditOpen(true); }} style={{ width: 28, height: 28 }} />
            </View>
            <Text style={{ color: c.sub, fontSize: 12.5, marginTop: 2 }}>{session.username ? `@${session.username} • ` : ''}চ্যাট আইডি {session.chatId}</Text>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
              <Chip label="টেলিগ্রাম সংযুক্ত" color={c.success} icon="checkmark-circle" />
              {session.mode !== 'mtproto' && <Chip label={`বট: @${session.botUsername}`} color={c.accent} icon="paper-plane" />}
              {session.mode === 'mtproto' && <Chip label="MTProto লগইন" color="#9C6ADE" icon="phone-portrait" />}
            </View>
          </View>
        </Card>

        {/* অ্যাপিয়ারেন্স */}
        <SectionTitle title="অ্যাপিয়ারেন্স" style={{ marginTop: 20 }} />
        <Card>
          <SegmentedControl
            options={[{ value: 'system', label: '🌗 সিস্টেম' }, { value: 'light', label: '☀️ লাইট' }, { value: 'dark', label: '🌙 ডার্ক' }]}
            value={state.settings.theme}
            onChange={(v) => dispatch({ type: 'UPDATE_SETTINGS', patch: { theme: v } })}
          />
          <View style={{ marginTop: 6 }}>
            <SettingRow icon="notifications" label="নোটিফিকেশন" sub="ব্যাকআপ সম্পন্ন হলে ডিভাইসে জানানো হবে" last right={<Switch value={state.settings.notifications} onValueChange={(v) => void toggleNotifications(v)} trackColor={{ false: c.border, true: c.accent }} thumbColor="#fff" />} />
          </View>
        </Card>

        {/* টেলিগ্রাম সংযোগ */}
        <SectionTitle title="টেলিগ্রাম সংযোগ" style={{ marginTop: 20 }} />
        <Card pad={false} style={{ paddingHorizontal: 16 }}>
          <SettingRow icon="server" iconBg={c.accent} label="API সার্ভার" sub={state.settings.apiBase} onPress={() => { setApiDraft(state.settings.apiBase); setApiOpen(true); }} right={<Ionicons name="chevron-forward" size={17} color={c.sub} />} />
          <SettingRow icon="cloud" iconBg={c.success} label="ক্লাউড স্টোরেজ" sub={`${TELEGRAM_LIMITS.storage} • ব্যবহৃত ${formatBytes(stats.cloudSize)} (${stats.cloudCount} ফাইল)`} right={<Chip label={`${TELEGRAM_LIMITS.botUploadMax}/আপলোড`} color={c.accent} />} />
          <SettingRow icon="swap-horizontal" iconBg={c.warning} label="নতুন বট সংযুক্ত করুন" sub="বর্তমান সেশন বদলে অন্য টোকেন দিয়ে লগইন" last onPress={() => setConfirmReconnect(true)} right={<Ionicons name="chevron-forward" size={17} color={c.sub} />} />
        </Card>

        {/* নিরাপত্তা */}
        <SectionTitle title="নিরাপত্তা" style={{ marginTop: 20 }} />
        <Card pad={false} style={{ paddingHorizontal: 16 }}>
          <SettingRow icon="lock-closed" iconBg={c.success} label="টোকেন সংরক্ষণ" sub="বট টোকেন শুধু এই ডিভাইসের লোকাল স্টোরেজে থাকে" />
          <SettingRow icon="shield-checkmark" iconBg={c.accent} label="এন্ড-টু-এন্ড TLS" sub="সব কল সরাসরি HTTPS-এ টেলিগ্রাম সার্ভারে যায়" last />
        </Card>

        {/* ড্রাইভ ইনডেক্স */}
        <SectionTitle title="ড্রাইভ ইনডেক্স" style={{ marginTop: 20 }} />
        <Card pad={false} style={{ paddingHorizontal: 16 }}>
          <SettingRow icon="add-circle" iconBg={c.accent} label="ফাইল যোগ করুন" sub="ডিভাইস থেকে আসল ফাইল বাছাই করে ব্যাকআপ" onPress={() => void pickAndQueue()} right={<Ionicons name="chevron-forward" size={17} color={c.sub} />} />
          {session.mode === 'mtproto' && (
            <SettingRow icon="sync" iconBg={c.success} label="ইনডেক্স রিফ্রেশ (Saved Messages)" sub="টেলিগ্রামে আগে থেকে থাকা ফাইল ড্রাইভে আনুন" onPress={() => void refreshIndex()} right={<Ionicons name="chevron-forward" size={17} color={c.sub} />} />
          )}
          <SettingRow icon="download-outline" iconBg={c.success} label="ইনডেক্স এক্সপোর্ট (JSON)" sub="পুরো ফাইল-তালিকা ব্যাকআপ ফাইলে সেভ করুন" onPress={() => void doExport()} right={<Ionicons name="chevron-forward" size={17} color={c.sub} />} />
          <SettingRow icon="push-outline" iconBg={c.accent} label="ইনডেক্স ইমপোর্ট (JSON)" sub="আগের এক্সপোর্ট করা তালিকা ফেরত এনে ড্রাইভ ফিরিয়ে আনুন" onPress={() => void doImport()} right={<Ionicons name="chevron-forward" size={17} color={c.sub} />} />
          <SettingRow icon="refresh" iconBg={c.danger} label="ইনডেক্স রিসেট" sub="লোকাল তালিকা মুছবে — টেলিগ্রামের ফাইল অক্ষত থাকবে" last onPress={() => setConfirmReset(true)} right={<Ionicons name="chevron-forward" size={17} color={c.sub} />} />
        </Card>

        {/* ignore ফিল্টার */}
        <SectionTitle title="ব্যাকআপ ignore ফিল্টার" style={{ marginTop: 20 }} />
        <Card>
          <Text style={{ color: c.sub, fontSize: 11.5, lineHeight: 17, marginBottom: 10 }}>
            “.ext” = এক্সটেনশন বাদ (যেমন .tmp); সাধারণ নাম = ফোল্ডার/পাথ সেগমেন্ট বাদ (যেমন Cache)। ওয়াচ-স্ক্যান ও ফাইল বাছাই উভয়ে প্রয়োগ হয়।
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
            {state.settings.ignore.map((p) => (
              <Pressable
                key={p}
                onPress={() => dispatch({ type: 'UPDATE_SETTINGS', patch: { ignore: state.settings.ignore.filter((x) => x !== p) } })}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.danger + '14', borderWidth: 1, borderColor: c.danger + '40', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 }}
              >
                <Text style={{ color: c.danger, fontSize: 11.5, fontWeight: '700' }}>{p}</Text>
                <Ionicons name="close" size={12} color={c.danger} />
              </Pressable>
            ))}
            {state.settings.ignore.length === 0 && <Text style={{ color: c.sub, fontSize: 11.5 }}>কোনো ignore প্যাটার্ন নেই</Text>}
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TextInput
              value={ignoreDraft}
              onChangeText={setIgnoreDraft}
              placeholder=".tmp অথবা Cache"
              placeholderTextColor={c.sub + '90'}
              autoCapitalize="none"
              returnKeyType="done"
              style={{ flex: 1, height: 44, borderRadius: 12, borderWidth: 1.4, borderColor: c.border, backgroundColor: c.inputBg, color: c.text, fontSize: 13, paddingHorizontal: 12 }}
            />
            <GhostButton
              label="যোগ"
              small
              disabled={!ignoreDraft.trim()}
              onPress={() => {
                const p = ignoreDraft.trim();
                if (!state.settings.ignore.includes(p)) dispatch({ type: 'UPDATE_SETTINGS', patch: { ignore: [...state.settings.ignore, p] } });
                setIgnoreDraft('');
              }}
            />
          </View>
        </Card>

        {/* রিস্টোর সেটিংস */}
        <SectionTitle title="রিস্টোর সেটিংস" style={{ marginTop: 20 }} />
        <Card>
          <Text style={{ color: c.sub, fontSize: 11.5, marginBottom: 8 }}>রিস্টোরের স্থান</Text>
          <SegmentedControl
            options={[{ value: 'default', label: 'ডিফল্ট ডাউনলোড' }, { value: 'folder', label: 'কাস্টম ফোল্ডার' }]}
            value={state.settings.restoreDest}
            onChange={(v) => dispatch({ type: 'UPDATE_SETTINGS', patch: { restoreDest: v } })}
          />
          {state.settings.restoreDest === 'folder' && (
            <View style={{ marginTop: 10 }}>
              {destSupported() ? (
                <GhostButton
                  small
                  label={destName ? `ফোল্ডার: ${destName} (বদলান)` : 'রিস্টোর ফোল্ডার বাছাই করুন'}
                  icon="folder-open"
                  onPress={async () => {
                    const n = await pickDest();
                    if (n) {
                      setDestName(n);
                      dispatch({ type: 'TOAST', text: `রিস্টোর ফোল্ডার সেট: ${n}`, kind: 'success' });
                    } else {
                      dispatch({ type: 'TOAST', text: 'ফোল্ডার বাছাই বাতিল হয়েছে', kind: 'info' });
                    }
                  }}
                />
              ) : (
                <Text style={{ color: c.sub, fontSize: 11, lineHeight: 16 }}>কাস্টম ফোল্ডার শুধু Chrome/Edge-এ সমর্থিত; অন্য ব্রাউজারে ডিফল্ট ডাউনলোড ব্যবহার হবে</Text>
              )}
            </View>
          )}
          <Text style={{ color: c.sub, fontSize: 11.5, marginTop: 12, marginBottom: 8 }}>একই নামের ফাইল থাকলে</Text>
          <SegmentedControl
            options={[{ value: 'ask', label: 'জিজ্ঞাসা' }, { value: 'overwrite', label: 'ওভাররাইট' }, { value: 'rename', label: 'নাম বদলে' }, { value: 'skip', label: 'বাদ' }]}
            value={state.settings.restoreConflict}
            onChange={(v) => dispatch({ type: 'UPDATE_SETTINGS', patch: { restoreConflict: v } })}
          />
          <Text style={{ color: c.sub, fontSize: 11, marginTop: 8, lineHeight: 16 }}>ডিফল্ট ডাউনলোডে ব্রাউজার নিজেই ডুপ্লিকেট নাম সামলায়; কাস্টম ফোল্ডারে উপরের নীতি প্রয়োগ হয়।</Text>
        </Card>

        {/* ডেভেলপার */}
        <SectionTitle title="ডেভেলপার" style={{ marginTop: 20 }} />
        <Card pad={false} style={{ paddingHorizontal: 16 }}>
          <SettingRow icon="logo-github" iconBg={c.text} label="GitHub ও ইঞ্জিন গাইড" sub="রিপো আপলোড + Local Bot API Server সেটআপ" onPress={() => navigation.navigate('DevGuide')} right={<Ionicons name="chevron-forward" size={17} color={c.sub} />} />
          <SettingRow icon="information-circle" iconBg={c.sub} label="ভার্সন" sub="টেলিকোভ (TeleCove) 2.0.0 • Expo SDK 57 • রিয়েল Bot API ইঞ্জিন" last right={<Chip label="রিয়েল" color={c.success} />} />
        </Card>

        {/* সম্পর্কে */}
        <Card style={{ marginTop: 20 }}>
          <Text style={{ color: c.sub, fontSize: 12, lineHeight: 19 }}>
            ℹ️ ফাইল জমা হয় আপনার আসল টেলিগ্রাম চ্যাটে (বটের সাথে প্রাইভেট চ্যাট)। টেলিগ্রামের নিজের সীমা: api.telegram.org-এ আপলোড ৫০ MB / ডাউনলোড ২০ MB। নিজের Local Bot API Server যুক্ত করলে ২০০০ MB পর্যন্ত চলবে — সেটআপ গাইড ডেভেলপার স্ক্রিনে।
          </Text>
        </Card>

        <GhostButton label="লগআউট করুন" icon="log-out-outline" danger onPress={() => setConfirmLogout(true)} style={{ marginTop: 20 }} />
        <Text style={{ color: c.sub, fontSize: 11, textAlign: 'center', marginTop: 14 }}>টেলিকোভ — আপনার ফোন, আসল টেলিগ্রাম ক্লাউডে ☁️</Text>
      </ScrollView>

      {/* নাম এডিট মোডাল */}
      <Modal visible={editOpen} transparent animationType="fade" onRequestClose={() => setEditOpen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: 28 }}>
          <View style={{ width: '100%', maxWidth: 380, backgroundColor: c.card, borderRadius: 20, padding: 22, borderWidth: 1, borderColor: c.border }}>
            <Text style={{ color: c.text, fontSize: 17, fontWeight: '800' }}>প্রোফাইলের নাম বদলান</Text>
            <TextInput
              value={nameDraft}
              onChangeText={setNameDraft}
              placeholder="আপনার নাম"
              placeholderTextColor={c.sub + '90'}
              autoFocus
              maxLength={40}
              returnKeyType="done"
              style={{ marginTop: 14, height: 50, borderRadius: 13, borderWidth: 1.4, borderColor: c.border, backgroundColor: c.inputBg, color: c.text, fontSize: 15.5, fontWeight: '600', paddingHorizontal: 14 }}
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
              <GhostButton label="বাতিল" small onPress={() => setEditOpen(false)} style={{ flex: 1 }} />
              <Pressable disabled={!nameDraft.trim()} onPress={() => { dispatch({ type: 'EDIT_PROFILE', name: nameDraft.trim() }); setEditOpen(false); }} style={{ flex: 1, opacity: nameDraft.trim() ? 1 : 0.4 }}>
                <View style={{ height: 40, borderRadius: 14, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: '#fff', fontSize: 13.5, fontWeight: '700' }}>সেভ করুন</Text>
                </View>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* API সার্ভার মোডাল */}
      <Modal visible={apiOpen} transparent animationType="fade" onRequestClose={() => setApiOpen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: 28 }}>
          <View style={{ width: '100%', maxWidth: 380, backgroundColor: c.card, borderRadius: 20, padding: 22, borderWidth: 1, borderColor: c.border }}>
            <Text style={{ color: c.text, fontSize: 17, fontWeight: '800' }}>API সার্ভার</Text>
            <Text style={{ color: c.sub, fontSize: 12, marginTop: 6, lineHeight: 18 }}>ডিফল্ট: https://api.telegram.org। নিজের Local Bot API Server চালালে তার ঠিকানা দিন (যেমন http://localhost:8081) — ফাইল সীমা ২০০০ MB হবে।</Text>
            <TextInput
              value={apiDraft}
              onChangeText={setApiDraft}
              placeholder="https://api.telegram.org"
              placeholderTextColor={c.sub + '90'}
              autoCapitalize="none"
              autoCorrect={false}
              style={{ marginTop: 14, height: 50, borderRadius: 13, borderWidth: 1.4, borderColor: c.border, backgroundColor: c.inputBg, color: c.text, fontSize: 13.5, paddingHorizontal: 14 }}
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
              <GhostButton label="বাতিল" small onPress={() => setApiOpen(false)} style={{ flex: 1 }} />
              <Pressable
                onPress={() => {
                  const base = apiDraft.trim().replace(/\/$/, '') || 'https://api.telegram.org';
                  dispatch({ type: 'UPDATE_SETTINGS', patch: { apiBase: base } });
                  dispatch({ type: 'TOAST', text: 'API সার্ভার আপডেট হয়েছে', kind: 'success' });
                  setApiOpen(false);
                }}
                style={{ flex: 1 }}
              >
                <View style={{ height: 40, borderRadius: 14, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: '#fff', fontSize: 13.5, fontWeight: '700' }}>সেভ করুন</Text>
                </View>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <ConfirmModal
        visible={confirmLogout}
        title="লগআউট করবেন?"
        message="লোকাল সেশন মুছে যাবে। টেলিগ্রাম চ্যাটের ফাইল অক্ষত থাকবে — আবার একই বট টোকেন দিয়ে লগইন করলেই ইনডেক্সসহ সব ফিরে পাবেন।"
        confirmLabel="লগআউট"
        danger
        onConfirm={() => { setConfirmLogout(false); dispatch({ type: 'LOGOUT' }); }}
        onCancel={() => setConfirmLogout(false)}
      />
      <ConfirmModal
        visible={confirmReconnect}
        title="নতুন বট সংযুক্ত করবেন?"
        message="বর্তমান সেশন মুছে যাবে এবং টোকেন স্ক্রিনে ফিরে যাবেন। আগের বটের চ্যাটে ফাইল থেকে যাবে।"
        confirmLabel="সংযোগ বদলান"
        onConfirm={() => { setConfirmReconnect(false); dispatch({ type: 'LOGOUT' }); }}
        onCancel={() => setConfirmReconnect(false)}
      />
      <ConfirmModal
        visible={confirmReset}
        title="ইনডেক্স রিসেট করবেন?"
        message="এই ডিভাইসের ড্রাইভ তালিকা ও কিউ মুছে যাবে। টেলিগ্রাম চ্যাটের আসল ফাইল মুছবে না — চাইলে টেলিগ্রাম থেকে নিজে দেখে নিতে পারবেন।"
        confirmLabel="রিসেট করুন"
        danger
        onConfirm={() => { setConfirmReset(false); dispatch({ type: 'RESET_INDEX' }); }}
        onCancel={() => setConfirmReset(false)}
      />
    </Screen>
  );
}
