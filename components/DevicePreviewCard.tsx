import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from '@react-navigation/native';
import { useApp, useTheme } from '../state/AppContext';
import { CATEGORIES, CATEGORY_ORDER, formatBytes } from '../lib/format';
import type { SourceFile } from '../lib/types';
import { Card, Chip, GhostButton, PrimaryButton, SectionTitle } from '../components/ui';
import {
  deviceScanSupported,
  getDeviceRootInfo,
  getLastDeviceScan,
  hasAllFilesAccess,
  scanDeviceRoot,
  type DeviceScanResult,
} from '../lib/deviceFiles';
import { getCachedMediaFiles, mediaPermissionGranted, scanMediaLibrary } from '../lib/mediaScan';

// ব্যাকআপ স্ক্রিনেই ফোনের আসল ছবি/ভিডিও/ডকুমেন্ট ও ফোল্ডার প্রিভিউ
export function DevicePreviewCard({ onOpen }: { onOpen: (params?: any) => void }) {
  const c = useTheme();
  const { dispatch } = useApp();
  const [scan, setScan] = useState<DeviceScanResult | null>(getLastDeviceScan());
  const [media, setMedia] = useState<SourceFile[]>(getCachedMediaFiles());
  const [mediaGranted, setMediaGranted] = useState(false);
  const [fullAccess, setFullAccess] = useState(false);
  const [safRoot, setSafRoot] = useState<{ uri: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const deviceTried = useRef(false);
  const mediaTried = useRef(false);

  const refresh = useCallback(async () => {
    setScan(getLastDeviceScan());
    setMedia(getCachedMediaFiles());
    let access = { full: false, saf: null as { uri: string; name: string } | null };
    if (deviceScanSupported()) {
      const [full, root] = await Promise.all([hasAllFilesAccess(), getDeviceRootInfo()]);
      access = { full, saf: root };
      setFullAccess(full);
      setSafRoot(root);
    }
    setMediaGranted(await mediaPermissionGranted());
    return access;
  }, []);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      void refresh().then(async (access) => {
        if (!alive) return;
        if (!deviceTried.current && (access.full || access.saf) && !getLastDeviceScan()) {
          deviceTried.current = true;
          setBusy(true);
          try {
            const r = await scanDeviceRoot({ mode: access.full ? 'full' : 'auto' });
            if (alive) setScan(r);
          } catch {
            // নীরব — ব্যবহারকারী নিজেও স্ক্যান করতে পারবেন
          } finally {
            if (alive) setBusy(false);
          }
        }
        // গ্যালারির অনুমতি আগেই দেওয়া থাকলে ব্যাকআপ স্ক্রিনেই মিডিয়া দেখাই
        if (alive && !mediaTried.current && getCachedMediaFiles().length === 0 && (await mediaPermissionGranted())) {
          mediaTried.current = true;
          setBusy(true);
          try {
            await scanMediaLibrary();
            if (alive) setMedia(getCachedMediaFiles());
          } catch {
            // নীরব
          } finally {
            if (alive) setBusy(false);
          }
        }
      });
      return () => {
        alive = false;
      };
    }, [refresh]),
  );

  const quickScan = async () => {
    setBusy(true);
    try {
      const r = await scanDeviceRoot({ mode: fullAccess ? 'full' : 'auto' });
      setScan(r);
      if (r.files.length) dispatch({ type: 'TOAST', text: `${r.files.length}টি ফাইল ও ${r.folders.length}টি ফোল্ডার পাওয়া গেছে`, kind: 'success', ttl: 3 });
      else dispatch({ type: 'TOAST', text: r.permissions[0]?.note || 'কোনো ফাইল পাওয়া যায়নি', kind: 'info', ttl: 4 });
    } catch (e: any) {
      dispatch({ type: 'TOAST', text: e?.message || 'স্ক্যান ব্যর্থ', kind: 'error', ttl: 4 });
    } finally {
      setBusy(false);
      void refresh();
    }
  };

  const hasAccess = fullAccess || !!safRoot;
  const hiddenCount = scan?.hiddenCount ?? 0;
  const devicePreview = (scan?.files ?? []).slice(0, 4);
  const scanMedia = (scan?.files ?? []).filter((f) => f.category === 'photos' || f.category === 'videos' || f.category === 'audio' || f.category === 'documents');
  const mediaPreview = (scanMedia.length ? scanMedia : media).slice(0, 4);
  const mediaTotal = scanMedia.length || media.length;

  return (
    <>
      <SectionTitle title="ফোনের ফাইল — ব্যাকআপ প্রিভিউ" style={{ marginTop: 20 }} />
      <Card>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Chip label={fullAccess ? 'সব ফাইল অ্যাক্সেস চালু' : safRoot ? `ফোল্ডার: ${safRoot.name}` : 'স্টোরেজ অ্যাক্সেস নেই'} color={hasAccess ? c.success : c.warning} icon={hasAccess ? 'checkmark-circle' : 'lock-closed'} />
          <Chip label={mediaGranted ? 'গ্যালারি অনুমতি আছে' : 'গ্যালারি অনুমতি নেই'} color={mediaGranted ? c.accent : c.warning} icon="images" />
        </View>

        <Text style={{ color: c.sub, fontSize: 11.5, marginTop: 10, lineHeight: 17 }}>
          {scan
            ? `${scan.rootName} — ${scan.files.length}টি ফাইল, ${scan.folders.length}টি ফোল্ডার, ${hiddenCount}টি হাইড ফাইল (সব ধরনের ফাইল সহ)`
            : mediaGranted
              ? `${mediaTotal}টি ছবি/ভিডিও/অডিও/ডকুমেন্ট পাওয়া গেছে`
              : 'ফোনের ছবি/ভিডিও/ডকুমেন্ট ও সব ফোল্ডার দেখতে অ্যাক্সেস দিন বা স্ক্যান করুন'}
        </Text>

        {scan && scan.files.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
            {CATEGORY_ORDER.map((cat) => {
              const n = scan.files.filter((f) => f.category === cat).length;
              if (!n) return null;
              return <Chip key={cat} label={`${CATEGORIES[cat].label} ${n}`} color={CATEGORIES[cat].color} icon={CATEGORIES[cat].icon} />;
            })}
          </View>
        )}

        {devicePreview.length > 0 && (
          <View style={{ marginTop: 10, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 8 }}>
            <Text style={{ color: c.text, fontSize: 12, fontWeight: '700', marginBottom: 2 }}>ডিভাইস থেকে পাওয়া ফাইল</Text>
            {devicePreview.map((f) => {
              const meta = CATEGORIES[f.category];
              const hidden = (f.name || '').startsWith('.') || (f.path || '').split('/').some((s) => s.startsWith('.'));
              return (
                <View key={f.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 }}>
                  <View style={{ width: 28, height: 28, borderRadius: 9, backgroundColor: meta.color + '20', alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name={meta.icon as any} size={14} color={meta.color} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: c.text, fontSize: 11.5, fontWeight: '600' }} numberOfLines={1}>{f.name}{hidden ? ' • হাইড' : ''}</Text>
                    <Text style={{ color: c.sub, fontSize: 9.5, fontFamily: 'monospace' }} numberOfLines={1}>{f.path}</Text>
                  </View>
                  <Text style={{ color: c.sub, fontSize: 10 }}>{formatBytes(f.size)}</Text>
                </View>
              );
            })}
          </View>
        )}

        {mediaPreview.length > 0 && (
          <View style={{ marginTop: 8, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 8 }}>
            <Text style={{ color: c.text, fontSize: 12, fontWeight: '700', marginBottom: 2 }}>ছবি, ভিডিও, অডিও ও ডকুমেন্ট</Text>
            {mediaPreview.map((f) => {
              const meta = CATEGORIES[f.category];
              return (
                <View key={f.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 }}>
                  <View style={{ width: 28, height: 28, borderRadius: 9, backgroundColor: meta.color + '20', alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name={meta.icon as any} size={14} color={meta.color} />
                  </View>
                  <Text style={{ color: c.text, fontSize: 11.5, fontWeight: '600', flex: 1 }} numberOfLines={1}>{f.name}</Text>
                  <Text style={{ color: c.sub, fontSize: 10 }}>{formatBytes(f.size)}</Text>
                </View>
              );
            })}
          </View>
        )}

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          <PrimaryButton small label="সব ফাইল দেখুন" icon="phone-portrait-outline" onPress={() => onOpen()} style={{ flex: 1 }} />
          {hasAccess && <GhostButton small label={busy ? '…' : 'স্ক্যান'} icon="scan" onPress={() => void quickScan()} disabled={busy} style={{ flex: 0.7 }} />}
        </View>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
          <GhostButton small label="গ্যালারি দেখুন" icon="images-outline" onPress={() => onOpen({ tab: 'gallery' })} style={{ flex: 1 }} />
          {!hasAccess && deviceScanSupported() && <GhostButton small label="অ্যাক্সেস দিন" icon="lock-open-outline" onPress={() => onOpen({ mode: 'full' })} style={{ flex: 1 }} />}
        </View>
        {busy && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
            <ActivityIndicator color={c.accent} size="small" />
            <Text style={{ color: c.sub, fontSize: 10.5 }}>পুরো ফোন স্ক্যান হচ্ছে — বড় স্টোরেজে একটু সময় নিতে পারে</Text>
          </View>
        )}
      </Card>
    </>
  );
}
