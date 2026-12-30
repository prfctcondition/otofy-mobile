import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Animated, Appearance, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Session, useOtofy } from '../src/context';
import { ActionSheet } from '../src/transport';

export const unstable_settings = { initialRouteName: '(tabs)' };

function Root() {
  const { colors, prefs, themeTransition, clearThemeTransition } = useOtofy();
  const { width, height } = useWindowDimensions();
  const [scale] = useState(() => new Animated.Value(0));
  const [opacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Appearance.setColorScheme(prefs.theme === 'system' ? 'auto' : prefs.theme);
  }, [prefs.theme]);

  // Desktop-parity circular expanding reveal from tap coordinates (380ms cubic-bezier(0.22,1,0.36,1))
  useEffect(() => {
    if (!themeTransition || prefs.reducedMotion) return;
    scale.setValue(0.01);
    opacity.setValue(1);
    const anim = Animated.sequence([
      Animated.timing(scale, {
        toValue: 1,
        duration: 360,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 180,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]);
    anim.start(({ finished }) => {
      if (finished) clearThemeTransition();
    });
    return () => anim.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [themeTransition?.seq]);

  const radius = themeTransition
    ? Math.ceil(
        Math.hypot(
          Math.max(themeTransition.x, width - themeTransition.x),
          Math.max(themeTransition.y, height - themeTransition.y)
        )
      )
    : 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style={colors.dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
          animation: prefs.reducedMotion ? 'none' : 'slide_from_right',
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="player" options={{ animation: prefs.reducedMotion ? 'none' : 'slide_from_bottom' }} />
        <Stack.Screen name="settings" />
        <Stack.Screen name="account" />
        <Stack.Screen name="transfer" />
        <Stack.Screen name="external" />
        <Stack.Screen name="stats" />
        <Stack.Screen name="sound" />
        <Stack.Screen name="connect" />
      </Stack>
      <ActionSheet />
      {themeTransition && radius > 0 && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden', zIndex: 9999 }]}>
          <Animated.View
            style={{
              position: 'absolute',
              left: themeTransition.x - radius,
              top: themeTransition.y - radius,
              width: radius * 2,
              height: radius * 2,
              borderRadius: radius,
              backgroundColor: themeTransition.toDark ? '#000000' : '#eef2f7',
              opacity,
              transform: [{ scale }],
            }}
          />
        </View>
      )}
    </View>
  );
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
  return (
    <Session fontsReady={fontsReady}>
      <Root />
    </Session>
  );
}
