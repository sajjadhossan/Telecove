import React, { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { VideoView, useVideoPlayer } from 'expo-video';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { useApp, useTheme } from '../state/AppContext';
import { CATEGORIES, formatBytes, formatDateTime } from '../lib/format';
import { messageLink } from '../lib/telegram';
import { getHandle, mediaUriFor } from '../lib/fileSource';
import { mediaSupport } from '../lib/mediaSupport';
import { Card, Chip, ConfirmModal, GhostButton, IconBtn, PrimaryButton, ProgressBar } from '../components/ui';

function mmss(s: number): string {
  const t = Math.max(0, Math.floor(s || 0));
  return `${Math.floor(t / 60)}:${(t % 60).toString().padStart(2, '0')}`;
}

function Unsupported({ reason }: { reason: string }) {
  const c = useTheme();
  return (
    <Card style={{ padding: 16 }}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
        <Ionicons name="alert-circle" size={22} color={c.warning} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.text, fontSize: 14, fontWeight: '700' }}>এই ফরম্যাটটি এখানে চালানো যাচ্ছে না</Text>
          <Text style={{ color: c.sub, fontSize: 12, marginTop: 4, lineHeight: 17 }}>{reason}</Text>
        </View>
      </View>
      <Text style={{ color: c.sub, fontSize: 11.5, marginTop: 10, lineHeight: 17 }}>ফাইলটি ক্লাউডে অক্ষত আছে — রিস্টোর করে ডিভাইসের নিজস্ব প্লেয়ার/ভিউয়ারে খুলুন।</Text>
    </Card>
  );
}

export default function FileDetailScreen({ navigation, route }: any) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { state, dispatch } = useApp();
  const fileId: string = route.params?.fileId;
  const file = state.cloud.find((f) => f.id === fileId);
  const source = file ? state.sources.find((d) => d.id === file.sourceId) : undefined;
  const restoreItem = file ? state.queue.find((q) => q.sourceId === file.sourceId && q.direction === 'restore' && q.status !== 'done' && q.status !== 'error') : undefined;
  const [confirmDel, setConfirmDel] = useState(false);
  const [fullOpen, setFullOpen] = useState(false);
  const [vidError, setVidError] = useState<string | null>(null);
  const [audError, setAudError] = useState<string | null>(null);
  const [imgError, setImgError] = useState(false);
  const [fit, setFit] = useState<'contain' | 'cover'>('contain');
  const [rate, setRate] = useState(1);
  const handle = file ? getHandle(file.sourceId) : undefined;
  const mediaSrc = Platform.OS === 'web' ? (file ? mediaUriFor(file.sourceId) : undefined) : handle?.uri;
  const isPhoto = file?.category === 'photos' && !!mediaSrc;
  const isVideo = file?.category === 'videos' && !!mediaSrc;
  const isAudio = file?.category === 'audio' && !!mediaSrc;
  const videoPlayer = useVideoPlayer(isVideo ? mediaSrc! : null);
  const audioPlayer = useAudioPlayer(isAudio ? mediaSrc! : null);
  const audioStatus = useAudioPlayerStatus(audioPlayer);
  const support: { supported: boolean; reason?: string } =
    file && (file.category === 'photos' || file.category === 'videos' || file.category === 'audio')
      ? mediaSupport(file.category, file.name)
      : { supported: true };

  useEffect(() => {
    if (!file) navigation.goBack();
  }, [file, navigation]);

  useEffect(() => {
    if (!isVideo) return;
    const sub = videoPlayer.addListener('statusChange', (p: any) => {
      if (p.status === 'error') setVidError(p.error?.message || 'ভিডিও প্লেব্যাক ব্যর্থ — কোডেক/কনটেইনার এই প্ল্যাটফর্মে সমর্থিত নাও হতে পারে।');
    });
    return () => sub.remove();
  }, [isVideo, videoPlayer]);

  const playAudio = () => {
    try {
      const r: any = audioPlayer.play();
      if (r?.catch) r.catch((e: any) => setAudError(e?.message || 'অডিও প্লেব্যাক ব্যর্থ — ফরম্যাটটি সমর্থিত নাও হতে পারে।'));
    } catch (e: any) {
      setAudError(e?.message || 'অডিও প্লেব্যাক ব্যর্থ');
    }
  };

  const cycleRate = () => {
    const next = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
    setRate(next);
    audioPlayer.playbackRate = next;
  };

  if (!file) return null;
  const meta = CATEGORIES[file.category];

  const copyLink = async () => {
    await Clipboard.setStringAsync(messageLink(state.session?.chatId || 0, file.msgId));
    dispatch({ type: 'TOAST', text: 'টেলিগ্রাম মেসেজ লিংক কপি হয়েছে', kind: 'success' });
  };

  const metaRow = (label: string, value: string, mono?: boolean) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.border }}>
      <Text style={{ color: c.sub, fontSize: 12.5 }}>{label}</Text>
      <Text style={{ color: c.text, fontSize: 12.5, fontWeight: '600', flex: 1, textAlign: 'right', fontFamily: mono ? 'monospace' : undefined }} numberOfLines={2}>{value}</Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8 }}>
        <IconBtn name="close" onPress={() => navigation.goBack()} label="বন্ধ করুন" />
        <Text style={{ color: c.text, fontSize: 17, fontWeight: '800', flex: 1, marginLeft: 4 }}>ফাইল ডিটেইল</Text>
        <Chip label="ক্লাউডে নিরাপদ" color={c.success} icon="shield-checkmark" />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32 }} showsVerticalScrollIndicator={false}>
        {file.category === 'photos' && !support.supported ? (
          <Unsupported reason={support.reason!} />
        ) : isPhoto && imgError ? (
          <Unsupported reason="ইমেজ লোড/ডিকোড ব্যর্থ — ফরম্যাটটি এই প্ল্যাটফর্মে সমর্থিত নাও হতে পারে।" />
        ) : isPhoto ? (
          <Pressable onPress={() => setFullOpen(true)} style={{ borderRadius: 22, overflow: 'hidden' }}>
            <Image source={{ uri: mediaSrc! }} style={{ height: 260, backgroundColor: c.card2 }} contentFit="cover" transition={200} onError={() => setImgError(true)} />
            <View style={{ position: 'absolute', bottom: 12, left: 14, backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, flexDirection: 'row', gap: 5, alignItems: 'center' }}>
              <Ionicons name="expand" size={12} color="#fff" />
              <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>ট্যাপ করে বড় দেখুন</Text>
            </View>
            <View style={{ position: 'absolute', bottom: 12, right: 14, backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
              <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>#{file.msgId}</Text>
            </View>
          </Pressable>
        ) : file.category === 'videos' && !support.supported ? (
          <Unsupported reason={support.reason!} />
        ) : isVideo && vidError ? (
          <Unsupported reason={vidError} />
        ) : isVideo ? (
          <View style={{ height: 260, borderRadius: 22, overflow: 'hidden', backgroundColor: '#000' }}>
            <VideoView player={videoPlayer} style={{ flex: 1 }} nativeControls contentFit="contain" />
            <View style={{ position: 'absolute', top: 10, right: 14, backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
              <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>#{file.msgId}</Text>
            </View>
          </View>
        ) : file.category === 'audio' && !support.supported ? (
          <Unsupported reason={support.reason!} />
        ) : isAudio && audError ? (
          <Unsupported reason={audError} />
        ) : isAudio ? (
          <Card style={{ padding: 16, gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <IconBtn name={audioStatus.playing ? 'pause-circle' : 'play-circle'} size={38} color={c.accent} onPress={() => (audioStatus.playing ? audioPlayer.pause() : playAudio())} style={{ width: 48, height: 48 }} label={audioStatus.playing ? 'বিরতি' : 'চালান'} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontSize: 13.5, fontWeight: '700' }}>{audioStatus.playing ? 'বাজছে…' : 'ইন-অ্যাপ অডিও প্লেয়ার'}</Text>
                <Text style={{ color: c.sub, fontSize: 11.5, marginTop: 2 }}>{mmss(audioStatus.currentTime)} / {mmss(audioStatus.duration)}</Text>
              </View>
              <Ionicons name="musical-notes" size={22} color={meta.color} />
            </View>
            <ProgressBar value={audioStatus.duration ? (audioStatus.currentTime / audioStatus.duration) * 100 : 0} color={meta.color} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <IconBtn name="play-skip-back" size={18} onPress={() => void audioPlayer.seekTo(Math.max(0, audioStatus.currentTime - 10))} label="১০ সেকেন্ড পেছনে" />
              <IconBtn name="play-skip-forward" size={18} onPress={() => void audioPlayer.seekTo(Math.min(audioStatus.duration || 0, audioStatus.currentTime + 10))} label="১০ সেকেন্ড সামনে" />
              <View style={{ flex: 1 }} />
              <Pressable onPress={cycleRate} style={{ backgroundColor: c.card2, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
                <Text style={{ color: c.accent, fontSize: 11, fontWeight: '800' }}>{rate}×</Text>
              </Pressable>
            </View>
          </Card>
        ) : (
          <LinearGradient colors={meta.grad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ height: 170, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={meta.icon as any} size={64} color="rgba(255,255,255,0.95)" />
            <View style={{ position: 'absolute', bottom: 12, right: 14, backgroundColor: 'rgba(0,0,0,0.25)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
              <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>#{file.msgId}</Text>
            </View>
          </LinearGradient>
        )}
        {(file.category === 'photos' || file.category === 'videos' || file.category === 'audio') && !mediaSrc && support.supported && (
          <View style={{ marginTop: 10 }}>
            <Chip label="প্রিভিউ নেই — সোর্স ফাইল এখন অ্যাক্সেসযোগ্য নেই" color={c.warning} icon="eye-off" />
          </View>
        )}

        <Text selectable style={{ color: c.text, fontSize: 18, fontWeight: '800', marginTop: 16, lineHeight: 25 }}>{file.name}</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
          <Chip label={meta.label} color={meta.color} icon={meta.icon} />
          <Chip label={formatBytes(file.size)} color={c.accent} icon="resize" />
          {!!file.restoredAt && <Chip label="ডিভাইসে রিস্টোর করা" color={c.success} icon="checkmark-done" />}
        </View>

        <Card style={{ marginTop: 16 }} pad={false}>
          <View style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
            {metaRow('আপলোডের সময়', formatDateTime(file.uploadedAt))}
            {metaRow('টেলিগ্রাম মেসেজ আইডি', `#${file.msgId}`)}
            {metaRow('টেলিগ্রাম file_id', `${file.fileId.slice(0, 22)}…`, true)}
            {metaRow('সোর্স পাথ', source?.path || (source?.source === 'pick' ? 'ফাইল পিকার থেকে বাছাই করা' : 'সোর্স ফাইল এখন অ্যাক্সেসযোগ্য নেই'), true)}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10 }}>
              <Text style={{ color: c.sub, fontSize: 12.5 }}>ডিভাইস স্ট্যাটাস</Text>
              <Text style={{ color: file.restoredAt ? c.success : c.text, fontSize: 12.5, fontWeight: '600' }}>{file.restoredAt ? 'রিস্টোর সম্পন্ন ✓' : 'টেলিগ্রাম ক্লাউডে নিরাপদ'}</Text>
            </View>
          </View>
        </Card>

        {restoreItem && (
          <Card style={{ marginTop: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="download" size={17} color={c.accent} />
              <Text style={{ color: c.text, fontSize: 13.5, fontWeight: '700', flex: 1 }}>
                {restoreItem.status === 'uploading' ? 'রিস্টোর হচ্ছে…' : restoreItem.status === 'paused' ? 'রিস্টোর বিরতিতে' : 'রিস্টোর অপেক্ষমাণ'}
              </Text>
              <Text style={{ color: c.accent, fontSize: 13, fontWeight: '800' }}>{Math.floor(restoreItem.progress)}%</Text>
            </View>
            <ProgressBar value={restoreItem.progress} style={{ marginTop: 10 }} />
          </Card>
        )}

        <PrimaryButton
          label={restoreItem ? 'রিস্টোর চলছে…' : 'ডিভাইসে রিস্টোর করুন'}
          icon="download"
          disabled={!!restoreItem}
          onPress={() => dispatch({ type: 'RESTORE_FILES', cloudIds: [file.id] })}
          style={{ marginTop: 18 }}
        />
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
          <GhostButton label="লিংক কপি" icon="link" small onPress={copyLink} style={{ flex: 1 }} />
          <GhostButton label="ডিলিট" icon="trash" danger small onPress={() => setConfirmDel(true)} style={{ flex: 1 }} />
        </View>
        <Text style={{ color: c.sub, fontSize: 11.5, textAlign: 'center', marginTop: 14, lineHeight: 17 }}>
          ডিলিট করলে ফাইলটি টেলিগ্রাম ক্লাউড থেকে মুছে যাবে —{'\n'}ডিভাইসের মূল ফাইল অক্ষত থাকবে
        </Text>
      </ScrollView>

      <Modal visible={fullOpen} transparent animationType="fade" onRequestClose={() => setFullOpen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.93)' }}>
          <Pressable onPress={() => setFullOpen(false)} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            {imgError ? (
              <Text style={{ color: '#fff', fontSize: 14, textAlign: 'center', padding: 24 }}>ইমেজ লোড/ডিকোড ব্যর্থ — ফরম্যাটটি এই প্ল্যাটফর্মে সমর্থিত নাও হতে পারে।</Text>
            ) : (
              <Image source={{ uri: mediaSrc! }} style={{ width: '100%', height: '82%' }} contentFit={fit} onError={() => setImgError(true)} />
            )}
          </Pressable>
          <IconBtn name="resize" color="#fff" label="ফিট বদলান" onPress={() => setFit((f) => (f === 'contain' ? 'cover' : 'contain'))} style={{ position: 'absolute', top: insets.top + 10, left: 14 }} />
          <IconBtn name="close" color="#fff" label="বন্ধ করুন" onPress={() => setFullOpen(false)} style={{ position: 'absolute', top: insets.top + 10, right: 14 }} />
        </View>
      </Modal>

      <ConfirmModal
        visible={confirmDel}
        title="ক্লাউড থেকে ডিলিট করবেন?"
        message={`"${file.name}" টেলিগ্রাম ক্লাউড থেকে মুছে যাবে। অটো-ব্যাকআপ এই ফাইলটি আর নিজে থেকে আপলোড করবে না।`}
        confirmLabel="ডিলিট করুন"
        danger
        onConfirm={() => { setConfirmDel(false); dispatch({ type: 'DELETE_FILES', cloudIds: [file.id] }); navigation.goBack(); }}
        onCancel={() => setConfirmDel(false)}
      />
    </View>
  );
}
