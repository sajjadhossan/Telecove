import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Image, Modal, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { useApp, useTheme } from '../state/AppContext';
import { shadow } from '../lib/theme';

export function Screen({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  return <View style={[{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }, style]}>{children}</View>;
}

export function AppHeader({ title, subtitle, onBack, right }: { title: string; subtitle?: string; onBack?: () => void; right?: React.ReactNode }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12, gap: 10 }}>
      {onBack && <IconBtn name="arrow-back" onPress={onBack} label="ফিরে যান" />}
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.text, fontSize: 22, fontWeight: '800' }}>{title}</Text>
        {!!subtitle && <Text style={{ color: c.sub, fontSize: 12.5, marginTop: 2 }}>{subtitle}</Text>}
      </View>
      {right}
    </View>
  );
}

export function Card({ children, style, pad = true }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; pad?: boolean }) {
  const c = useTheme();
  return (
    <View style={[{ backgroundColor: c.card, borderRadius: 18, borderWidth: 1, borderColor: c.border, padding: pad ? 16 : 0 }, shadow(c.dark), style]}>
      {children}
    </View>
  );
}

export function PrimaryButton({ label, icon, onPress, disabled, small, style }: { label: string; icon?: string; onPress?: () => void; disabled?: boolean; small?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [{ opacity: disabled ? 0.45 : pressed ? 0.85 : 1 }, style]}>
      <LinearGradient
        colors={['#2AABEE', '#229ED9']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ height: small ? 42 : 52, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 18 }}
      >
        {!!icon && <Ionicons name={icon as any} size={small ? 17 : 20} color="#fff" />}
        <Text style={{ color: '#fff', fontSize: small ? 14 : 16, fontWeight: '700' }}>{label}</Text>
      </LinearGradient>
    </Pressable>
  );
}

export function GhostButton({ label, icon, onPress, danger, small, style, disabled }: { label: string; icon?: string; onPress?: () => void; danger?: boolean; small?: boolean; style?: StyleProp<ViewStyle>; disabled?: boolean }) {
  const c = useTheme();
  const col = danger ? c.danger : c.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        { height: small ? 40 : 50, borderRadius: 14, borderWidth: 1.2, borderColor: danger ? c.danger + '55' : c.border, backgroundColor: pressed ? c.glass : c.card, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16, opacity: disabled ? 0.45 : 1 },
        style,
      ]}
    >
      {!!icon && <Ionicons name={icon as any} size={small ? 16 : 19} color={col} />}
      <Text style={{ color: col, fontSize: small ? 13.5 : 15, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

export function IconBtn({ name, onPress, color, size = 21, bg, style, label }: { name: string; onPress?: () => void; color?: string; size?: number; bg?: string; style?: StyleProp<ViewStyle>; label?: string }) {
  const c = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => [{ width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: bg || (pressed ? c.glass : 'transparent') }, style]}
    >
      <Ionicons name={name as any} size={size} color={color || c.text} />
    </Pressable>
  );
}

export function Chip({ label, color, icon }: { label: string; color: string; icon?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: color + '1E', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
      {!!icon && <Ionicons name={icon as any} size={12} color={color} />}
      <Text style={{ color, fontSize: 11.5, fontWeight: '700' }}>{label}</Text>
    </View>
  );
}

export function ProgressBar({ value, color, height = 6, style }: { value: number; color?: string; height?: number; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, { toValue: Math.max(0, Math.min(100, value)), duration: 380, useNativeDriver: false }).start();
  }, [value, anim]);
  const width = anim.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] });
  return (
    <View style={[{ height, borderRadius: height, backgroundColor: c.glass, overflow: 'hidden' }, style]}>
      <Animated.View style={{ width, height: '100%', borderRadius: height, backgroundColor: color || c.accent }} />
    </View>
  );
}

export function SectionTitle({ title, action, onAction, style }: { title: string; action?: string; onAction?: () => void; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }, style]}>
      <Text style={{ color: c.text, fontSize: 16.5, fontWeight: '800' }}>{title}</Text>
      {!!action && (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={{ color: c.accent, fontSize: 13.5, fontWeight: '700' }}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function EmptyState({ icon, title, sub, children }: { icon: string; title: string; sub?: string; children?: React.ReactNode }) {
  const c = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 36, paddingHorizontal: 24 }}>
      <View style={{ width: 72, height: 72, borderRadius: 24, backgroundColor: c.glass, alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}>
        <Ionicons name={icon as any} size={32} color={c.sub} />
      </View>
      <Text style={{ color: c.text, fontSize: 16, fontWeight: '700', textAlign: 'center' }}>{title}</Text>
      {!!sub && <Text style={{ color: c.sub, fontSize: 13, textAlign: 'center', marginTop: 6, lineHeight: 19 }}>{sub}</Text>}
      {children}
    </View>
  );
}

export function SettingRow({ icon, iconBg, label, sub, right, onPress, last }: { icon: string; iconBg?: string; label: string; sub?: string; right?: React.ReactNode; onPress?: () => void; last?: boolean }) {
  const c = useTheme();
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: last ? 0 : 1, borderBottomColor: c.border, backgroundColor: pressed && onPress ? c.glass : 'transparent' })}>
      <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: (iconBg || c.accent) + '22', alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon as any} size={18} color={iconBg || c.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.text, fontSize: 14.5, fontWeight: '600' }}>{label}</Text>
        {!!sub && <Text style={{ color: c.sub, fontSize: 12, marginTop: 2, lineHeight: 16 }}>{sub}</Text>}
      </View>
      {right}
    </Pressable>
  );
}

export function SegmentedControl<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: c.inputBg, borderRadius: 12, padding: 3, borderWidth: 1, borderColor: c.border }}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} style={{ flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center', backgroundColor: active ? c.accent : 'transparent' }}>
            <Text style={{ color: active ? '#fff' : c.sub, fontSize: 12.5, fontWeight: '700' }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function ConfirmModal({ visible, title, message, confirmLabel = 'নিশ্চিত করুন', danger, onConfirm, onCancel }: { visible: boolean; title: string; message: string; confirmLabel?: string; danger?: boolean; onConfirm: () => void; onCancel: () => void }) {
  const c = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: 28 }}>
        <View style={{ width: '100%', maxWidth: 380, backgroundColor: c.card, borderRadius: 20, padding: 22, borderWidth: 1, borderColor: c.border }}>
          <View style={{ width: 48, height: 48, borderRadius: 15, backgroundColor: (danger ? c.danger : c.accent) + '22', alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}>
            <Ionicons name={(danger ? 'warning' : 'help-circle') as any} size={24} color={danger ? c.danger : c.accent} />
          </View>
          <Text style={{ color: c.text, fontSize: 17, fontWeight: '800' }}>{title}</Text>
          <Text style={{ color: c.sub, fontSize: 13.5, marginTop: 8, lineHeight: 20 }}>{message}</Text>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
            <GhostButton label="বাতিল" onPress={onCancel} small style={{ flex: 1 }} />
            <Pressable onPress={onConfirm} style={{ flex: 1 }}>
              <View style={{ height: 40, borderRadius: 14, backgroundColor: danger ? c.danger : c.accent, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#fff', fontSize: 13.5, fontWeight: '700' }}>{confirmLabel}</Text>
              </View>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function ToastHost() {
  const { state, dispatch } = useApp();
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const anim = useRef(new Animated.Value(-130)).current;
  const [rendered, setRendered] = useState(state.toast);
  const toastRef = useRef(state.toast);
  toastRef.current = state.toast;

  useEffect(() => {
    if (state.toast) {
      setRendered(state.toast);
      Animated.spring(anim, { toValue: 0, useNativeDriver: true, speed: 16, bounciness: 5 }).start();
    } else {
      Animated.timing(anim, { toValue: -130, duration: 220, useNativeDriver: true }).start(() => {
        // পুরনো exit-অ্যানিমেশনের কলব্যাক যেন নতুন টোস্ট না মোছে
        if (!toastRef.current) setRendered(null);
      });
    }
  }, [state.toast?.id, anim]);

  const show = state.toast || rendered;
  if (!show) return null;
  const col = show.kind === 'success' ? c.success : show.kind === 'error' ? c.danger : c.accent;
  const icon = show.kind === 'success' ? 'checkmark-circle' : show.kind === 'error' ? 'alert-circle' : 'information-circle';
  return (
    <Animated.View style={{ position: 'absolute', top: insets.top + 10, left: 16, right: 16, alignItems: 'center', transform: [{ translateY: anim }], zIndex: 999 }} pointerEvents="box-none">
      <Pressable
        onPress={() => dispatch({ type: 'DISMISS_TOAST' })}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, maxWidth: 480, width: '100%', ...shadow(c.dark) }}
      >
        <Ionicons name={icon as any} size={20} color={col} />
        <Text style={{ color: c.text, fontSize: 13.5, fontWeight: '600', flex: 1 }} numberOfLines={2}>{show.text}</Text>
      </Pressable>
    </Animated.View>
  );
}

export function Avatar({ name, color, size = 48 }: { name: string; color: string; size?: number }) {
  return (
    <LinearGradient colors={[color, color + 'BB']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontSize: size * 0.42, fontWeight: '800' }}>{(name || '?').trim().charAt(0).toUpperCase()}</Text>
    </LinearGradient>
  );
}

export function CodeBlock({ code }: { code: string }) {
  const c = useTheme();
  const { dispatch } = useApp();
  const copy = async () => {
    await Clipboard.setStringAsync(code);
    dispatch({ type: 'TOAST', text: 'কপি হয়েছে — টার্মিনালে পেস্ট করুন', kind: 'success' });
  };
  return (
    <View style={{ backgroundColor: c.codeBg, borderRadius: 12, borderWidth: 1, borderColor: c.border, padding: 14, paddingRight: 44 }}>
      <Text selectable style={{ color: '#9FD3F5', fontSize: 12, lineHeight: 19, fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }) }}>{code}</Text>
      <IconBtn name="copy-outline" size={17} color="#9FD3F5" onPress={copy} style={{ position: 'absolute', top: 6, right: 6 }} />
    </View>
  );
}

// ওয়েবে সরাসরি <img> (blob/data URI নির্ভরযোগ্য); নেটিভে string হলে RN Image, native image ref হলে expo-image
export function MediaThumb({ uri, style, fit = 'cover', onError }: { uri: any; style?: any; fit?: 'cover' | 'contain'; onError?: () => void }) {
  if (Platform.OS === 'web') {
    if (typeof uri !== 'string') return null;
    return React.createElement('img', {
      src: uri,
      onError,
      style: { display: 'block', objectFit: fit, ...(style as any) },
    });
  }
  if (typeof uri === 'string') return <Image source={{ uri }} style={style} resizeMode={fit} onError={onError} />;
  return <ExpoImage source={uri} style={style} contentFit={fit} />;
}

export function Loading({ label }: { label?: string }) {
  const c = useTheme();
  return (
    <View style={{ paddingVertical: 30, alignItems: 'center', gap: 10 }}>
      <ActivityIndicator color={c.accent} />
      {!!label && <Text style={{ color: c.sub, fontSize: 12.5 }}>{label}</Text>}
    </View>
  );
}

export const row = StyleSheet.create({ center: { flexDirection: 'row', alignItems: 'center' } });
