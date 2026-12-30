import { Tabs } from 'expo-router/js-tabs';
import { TabReset } from '../../src/TabReset';
import { useEffect, useState } from 'react';
import { Keyboard, Pressable, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useOtofy } from '../../src/context';
import { Mini } from '../../src/transport';
import { Icon, Label, s } from '../../src/ui';

export default function Navigation() {
  const { colors, t, prefs } = useOtofy();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [keyboardY, setKeyboardY] = useState<number>();
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', e => setKeyboardY(e.endCoordinates.screenY));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardY(undefined));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const [reset, setReset] = useState<Record<string, number>>({});
  const items = [
    { name: 'index', title: t.home, icon: 'home', outline: 'home-outline' },
    { name: 'search', title: t.search, icon: 'search', outline: 'search-outline' },
    { name: 'library', title: t.library, icon: 'library', outline: 'library-outline' },
  ] as const;

  return (
    <TabReset.Provider value={reset}>
      <Tabs
        backBehavior="history"
        screenOptions={{ headerShown: false }}
        tabBar={({ state, emitter, navigateToTab }) =>
          prefs.welcome ? null : (
            <View
              style={{
                paddingBottom: keyboardY ? Math.max(0, height - keyboardY) : insets.bottom,
                backgroundColor: colors.dark ? '#08080c' : 'rgba(255,255,255,0.97)',
                borderTopWidth: 1,
                borderTopColor: colors.border,
                paddingTop: 0,
              }}
            >
              <Mini />
              {!keyboardY && (
                <View style={[s.row, { paddingHorizontal: 10, paddingTop: 2 }]}>
                  {state.routes.map((route, index) => {
                    const item = items.find(tab => tab.name === route.name);
                    if (!item) return null;
                    const active = state.index === index;
                    return (
                      <Pressable
                        key={route.key}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: active }}
                        accessibilityLabel={item.title}
                        testID={'tab-' + route.name}
                        style={({ pressed }) => [
                          s.center,
                          s.grow,
                          { minHeight: 54, gap: 3, paddingVertical: 4, opacity: pressed ? 0.65 : 1 },
                        ]}
                        onPress={() => {
                          const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                          if (event.defaultPrevented) return;
                          if (active) {
                            Keyboard.dismiss();
                            setReset(old => ({ ...old, [route.name]: (old[route.name] ?? 0) + 1 }));
                          } else navigateToTab(route.key);
                        }}
                      >
                        <Icon
                          size={21}
                          name={active ? item.icon : item.outline}
                          color={active ? colors.ink : colors.dim}
                        />
                        <Label
                          size={11}
                          weight={active ? 'bold' : 'regular'}
                          style={{ color: active ? colors.ink : colors.dim }}
                        >
                          {item.title}
                        </Label>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>
          )
        }
      >
        {items.map(item => (
          <Tabs.Screen key={item.name} name={item.name} options={{ title: item.title }} />
        ))}
      </Tabs>
    </TabReset.Provider>
  );
}
