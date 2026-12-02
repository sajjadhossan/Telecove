import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { PrimaryButton } from '../components/ui';

const FEATURES = [
  { icon: 'cloud-done', title: 'আনলিমিটেড ক্লাউড স্টোরেজ', sub: 'ফাইল জমা হয় আপনার আসল টেলিগ্রাম চ্যাটেই' },
  { icon: 'flash', title: 'A to Z অটো ব্যাকআপ', sub: 'ছবি, ভিডিও, অডিও, ডকুমেন্ট, APK, কন্টাক্ট — সবকিছু' },
  { icon: 'swap-vertical', title: 'ম্যানুয়াল ব্যাকআপ ও রিস্টোর', sub: 'যখন খুশি ব্যাকআপ করুন, যেকোনো ফোনে ফেরত নিন' },
  { icon: 'shield-checkmark', title: 'আপনার অ্যাকাউন্ট, আপনার ডেটা', sub: 'ফাইল থাকে শুধুই আপনার টেলিগ্রাম অ্যাকাউন্টে' },
];

export default function WelcomeScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  return (
    <LinearGradient colors={['#123047', '#0E1621', '#0B121B']} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 28, paddingBottom: insets.bottom + 24, paddingHorizontal: 24 }} showsVerticalScrollIndicator={false}>
        <View style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(245,166,35,0.15)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
          <Ionicons name="flash" size={13} color="#7CF29C" />
          <Text style={{ color: '#7CF29C', fontSize: 11.5, fontWeight: '700' }}>রিয়েল টেলিগ্রাম ইঞ্জিন • লাইভ Bot API</Text>
        </View>

        <View style={{ alignItems: 'center', marginTop: 30 }}>
          <LinearGradient colors={['#2AABEE', '#1B7FBF']} style={{ width: 96, height: 96, borderRadius: 30, alignItems: 'center', justifyContent: 'center', shadowColor: '#2AABEE', shadowOpacity: 0.45, shadowRadius: 24, shadowOffset: { width: 0, height: 8 }, elevation: 10 }}>
            <Ionicons name="paper-plane" size={46} color="#fff" />
          </LinearGradient>
          <Text style={{ color: '#F5F7FA', fontSize: 34, fontWeight: '800', marginTop: 20 }}>টেলিকোভ</Text>
          <Text style={{ color: '#2AABEE', fontSize: 12, fontWeight: '800', letterSpacing: 3, marginTop: 4 }}>TELECOVE</Text>
          <Text style={{ color: '#8FA6BA', fontSize: 14.5, textAlign: 'center', marginTop: 8, lineHeight: 21 }}>
            আপনার পুরো ফোন — টেলিগ্রাম ক্লাউডে।{'\n'}আনলিমিটেড স্টোরেজ, আজীবনের জন্য।
          </Text>
        </View>

        <View style={{ marginTop: 30, gap: 12 }}>
          {FEATURES.map((f) => (
            <View key={f.title} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.09)', borderRadius: 16, padding: 14 }}>
              <View style={{ width: 42, height: 42, borderRadius: 13, backgroundColor: 'rgba(42,171,238,0.18)', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={f.icon as any} size={20} color="#2AABEE" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: '#F5F7FA', fontSize: 14.5, fontWeight: '700' }}>{f.title}</Text>
                <Text style={{ color: '#8FA6BA', fontSize: 12, marginTop: 3, lineHeight: 17 }}>{f.sub}</Text>
              </View>
            </View>
          ))}
        </View>

        <PrimaryButton label="টেলিগ্রাম সংযুক্ত করুন" icon="paper-plane" onPress={() => navigation.navigate('Connect')} style={{ marginTop: 28 }} />
        <Text style={{ color: '#5E7488', fontSize: 11.5, textAlign: 'center', marginTop: 14, lineHeight: 17 }}>
          আসল টেলিগ্রাম সার্ভার • ফাইল সীমা: আপলোড ৫০ MB / ডাউনলোড ২০ MB{'\n'}(নিজের Local Bot API Server যুক্ত করলে ২০০০ MB)
        </Text>
      </ScrollView>
    </LinearGradient>
  );
}
