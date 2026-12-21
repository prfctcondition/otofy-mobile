import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Appearance } from 'react-native';
import { Session, useOtofy } from '../src/context';
import { ActionSheet } from '../src/transport';

export const unstable_settings = { initialRouteName: '(tabs)' };

function Root() {
  const { colors, prefs } = useOtofy();
  useEffect(() => {
    Appearance.setColorScheme(prefs.theme === 'system' ? 'auto' : prefs.theme);
  }, [prefs.theme]);
  return <>
    <StatusBar style={colors.dark ? 'light' : 'dark'} />
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg },
      animation: prefs.reducedMotion ? 'none' : 'slide_from_right' }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="player" options={{ animation: prefs.reducedMotion ? 'none' : 'slide_from_bottom' }} />
      <Stack.Screen name="settings" />
      <Stack.Screen name="account" />
      <Stack.Screen name="transfer" />
      <Stack.Screen name="external" />
      <Stack.Screen name="stats" />
      <Stack.Screen name="sound" />
    </Stack>
    <ActionSheet />
  </>;
}

export default function Layout() {
  const [fontsReady, error] = useFonts({
    interregular: require('@expo-google-fonts/inter/500Medium/Inter_500Medium.ttf'),
    interbold: require('@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf'),
    interheavy: require('@expo-google-fonts/inter/800ExtraBold/Inter_800ExtraBold.ttf'),
    jakartaregular: require('@expo-google-fonts/plus-jakarta-sans/500Medium/PlusJakartaSans_500Medium.ttf'),
    jakartabold: require('@expo-google-fonts/plus-jakarta-sans/700Bold/PlusJakartaSans_700Bold.ttf'),
    jakartaheavy: require('@expo-google-fonts/plus-jakarta-sans/800ExtraBold/PlusJakartaSans_800ExtraBold.ttf'),
    timer: require('@expo-google-fonts/jetbrains-mono/500Medium/JetBrainsMono_500Medium.ttf'),
  });
  if (!fontsReady && !error) return null;
  return <Session fontsReady={fontsReady}><Root /></Session>;
}
