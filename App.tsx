import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

import { AppProvider, useApp, useTheme } from './state/AppContext';
import { ToastHost } from './components/ui';
import { LockScreen } from './components/LockScreen';
import WelcomeScreen from './screens/WelcomeScreen';
import ConnectScreen from './screens/ConnectScreen';
import SyncingScreen from './screens/SyncingScreen';
import BotSetupScreen from './screens/BotSetupScreen';
import HomeScreen from './screens/HomeScreen';
import DriveScreen from './screens/DriveScreen';
import FolderScreen from './screens/FolderScreen';
import BackupScreen from './screens/BackupScreen';
import ActivityScreen from './screens/ActivityScreen';
import SettingsScreen from './screens/SettingsScreen';
import FileDetailScreen from './screens/FileDetailScreen';
import DevGuideScreen from './screens/DevGuideScreen';
import SessionTransferScreen from './screens/SessionTransferScreen';
import DeviceFilesScreen from './screens/DeviceFilesScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const TAB_ICONS: Record<string, [string, string]> = {
  Home: ['home', 'home-outline'],
  Drive: ['cloud', 'cloud-outline'],
  Backup: ['cloud-upload', 'cloud-upload-outline'],
  Activity: ['pulse', 'pulse-outline'],
  Settings: ['settings', 'settings-outline'],
};

const TAB_LABELS: Record<string, string> = {
  Home: 'হোম',
  Drive: 'ড্রাইভ',
  Backup: 'ব্যাকআপ',
  Activity: 'অ্যাক্টিভিটি',
  Settings: 'সেটিংস',
};

function MainTabs() {
  const c = useTheme();
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.sub,
        tabBarStyle: { backgroundColor: c.card, borderTopColor: c.border, borderTopWidth: 1 },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        sceneStyle: { backgroundColor: c.bg },
        tabBarIcon: ({ focused, color, size }) => {
          const pair = TAB_ICONS[route.name] || ['ellipse', 'ellipse-outline'];
          return <Ionicons name={(focused ? pair[0] : pair[1]) as any} size={size - 2} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ tabBarLabel: TAB_LABELS.Home }} />
      <Tab.Screen name="Drive" component={DriveScreen} options={{ tabBarLabel: TAB_LABELS.Drive }} />
      <Tab.Screen name="Backup" component={BackupScreen} options={{ tabBarLabel: TAB_LABELS.Backup }} />
      <Tab.Screen name="Activity" component={ActivityScreen} options={{ tabBarLabel: TAB_LABELS.Activity }} />
      <Tab.Screen name="Settings" component={SettingsScreen} options={{ tabBarLabel: TAB_LABELS.Settings }} />
    </Tab.Navigator>
  );
}

function Root() {
  const { state } = useApp();
  const c = useTheme();

  if (!state.hydrated) {
    return (
      <View style={{ flex: 1, backgroundColor: '#0E1621', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
        <Ionicons name="paper-plane" size={58} color="#2AABEE" />
        <ActivityIndicator color="#2AABEE" />
      </View>
    );
  }

  const base = c.dark ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: { ...base.colors, background: c.bg, card: c.card, primary: c.accent, text: c.text, border: c.border },
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <NavigationContainer theme={navTheme}>
        <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'slide_from_right' }}>
          {state.session ? (
            <>
              <Stack.Screen name="Main" component={MainTabs} options={{ animation: 'fade' }} />
              <Stack.Screen name="BotSetupManage" component={BotSetupScreen} />
              <Stack.Screen name="Folder" component={FolderScreen} />
              <Stack.Screen name="FileDetail" component={FileDetailScreen} options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
              <Stack.Screen name="DevGuide" component={DevGuideScreen} />
              <Stack.Screen name="SessionTransfer" component={SessionTransferScreen} />
              <Stack.Screen name="DeviceFiles" component={DeviceFilesScreen} />
            </>
          ) : (
            <>
              <Stack.Screen name="Welcome" component={WelcomeScreen} options={{ animation: 'fade' }} />
              <Stack.Screen name="Connect" component={ConnectScreen} />
              <Stack.Screen name="Syncing" component={SyncingScreen} options={{ animation: 'fade' }} />
              <Stack.Screen name="BotSetup" component={BotSetupScreen} />
            </>
          )}
        </Stack.Navigator>
      </NavigationContainer>
      {state.locked && <LockScreen />}
      <ToastHost />
      <StatusBar style={c.dark ? 'light' : 'dark'} />
    </View>
  );
}

export default function App() {
  // ওয়েবে আইকন ফন্ট প্রিলোড — না হলে আইকন বক্স হয়ে যায়
  const [fontsLoaded] = useFonts({
    ...Ionicons.font,
  });

  if (!fontsLoaded) {
    return (
      <View style={{ flex: 1, backgroundColor: '#0E1621', alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color="#2AABEE" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <AppProvider>
        <Root />
      </AppProvider>
    </SafeAreaProvider>
  );
}
