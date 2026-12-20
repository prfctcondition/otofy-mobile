import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import Ionicons from '@expo/vector-icons/Ionicons';
import { type ComponentProps, type PropsWithChildren } from 'react';
import { Image, Pressable, StyleSheet, Text, View, useWindowDimensions, type TextProps } from 'react-native';
import { useOtofy } from './context';


export type Glyph = ComponentProps<typeof Ionicons>['name'];
export function Icon({ name, color, size = 23 }: { name: Glyph; color?: string; size?: number }) {
  const { colors } = useOtofy();
  return <Ionicons accessible={false} name={name} color={color ?? colors.ink} size={size} />;
}
export function Button({ name, label, press, color, size, disabled, testID }: {
  name: Glyph; label: string; press: () => void; color?: string; size?: number; disabled?: boolean; testID?: string;
}) {
  return <Pressable testID={testID} accessibilityLabel={label} accessibilityRole="button"
    disabled={disabled} onPress={press} style={({ pressed }) => [s.icon, { opacity: pressed || disabled ? .4 : 1 }]}>
    <Icon name={name} color={color} size={size} />
  </Pressable>;
}
export function Label({ children, size = 16, weight = 'regular', muted, style, ...rest }: TextProps & {
  size?: number; weight?: 'regular' | 'bold' | 'heavy' | 'mono'; muted?: boolean;
}) {
  const { t, prefs, colors, fontsReady } = useOtofy();
  const latin = prefs.language === 'en' || children === 'otofy' || children === t.album;
  const font = weight === 'mono' ? 'timer' : (latin ? 'jakarta' : 'inter') + weight;
  return <Text {...rest} style={[{ color: muted ? colors.muted : colors.ink, fontSize: size,
    fontFamily: fontsReady ? font : undefined, letterSpacing: size >= 20 ? -.7 : -.15 }, style]}>{children}</Text>;
}
export function Heading({ children }: PropsWithChildren) {
  return <Label weight="heavy" size={23} style={{ marginTop: 18, marginBottom: 12 }}>{children}</Label>;
}
export function Background() {
  const { colors } = useOtofy();
  const { width, height } = useWindowDimensions();
  const diameter = Math.min(width, 630);
  return <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg, overflow: 'hidden' }]} pointerEvents="none">
    {[
      { x: .1, y: .05, paint: '#6366f147, #38bdf81a 50%', alpha: colors.dark ? .16 : .64 },
      { x: .55, y: .45, paint: '#38bdf838, #818cf814 50%', alpha: colors.dark ? .12 : .56 },
      { x: .95, y: .92, paint: '#e879f940, #c084fc14 50%', alpha: colors.dark ? .16 : .64 },
    ].map(({ x, y, paint, alpha }) => <View key={x} style={{ position: 'absolute', width: diameter,
      height: diameter, top: height * y - diameter / 2, left: width * x - diameter / 2, opacity: alpha,
      backgroundImage: 'radial-gradient(circle closest-side, ' + paint + ', transparent)' }} />)}
  </View>;
}

const cells = {
  wave: [2, 3, 'wave', 0], artist: [2, 3, 'dots', 'arc'], album: [0, 1, 3, 'arc'],
  genre: [3, 1, 'dots', 2],
} as const;
type Cell = typeof cells[keyof typeof cells][number];

function Tile({ cell, accent, size }: { cell: Cell; accent: string; size: number }) {
  if (typeof cell === 'number') {
    // All four local demo photos share one sprite. Clip each cell separately.
    return <Image source={require('../assets/demo.png')} fadeDuration={0} style={{
      position: 'absolute', width: '200%', height: '200%',
      left: cell % 2 ? '-100%' : 0, top: cell >= 2 ? '-100%' : 0,
    }} />;
  }
  return <View style={[StyleSheet.absoluteFill, s.center, { backgroundColor: accent }]}>
    {cell === 'wave' ? <MaterialCommunityIcons name="waves" color="white" size={size * .72} />
      : cell === 'dots' ? <View style={s.dots}>{Array.from({ length: 9 }, (_, i) =>
        <View key={i} style={s.dot} />)}</View> : <View style={s.arc} />}
  </View>;
}

export function Art({ id, size, ids }: { id: string; size: number; ids?: string[] }) {
  const { songs } = useOtofy();
  const cover = songs[id]?.cover;
  const tiles = cells[id as keyof typeof cells];
  const art = ids?.filter(key => songs[key]?.cover || key === 'dawn' || key === 'dusk').slice(0, 3) ?? [];
  const palette = ['#4141d8','#a02961','#145e75','#7151a6','#215f58'];
  const accent = palette[id.charCodeAt(0) % palette.length] ?? palette[0];
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[s.center, { overflow: 'hidden', width: size, height: size, borderRadius: size < 60 ? 7 : 12,
      backgroundColor: '#142347', flexDirection: 'row', flexWrap: 'wrap', alignContent: 'center' }]}>
    {id === 'liked' || id === 'history' ?
      <Icon name={id === 'liked' ? 'heart' : 'time-outline'} color="white" size={size * .5} />
      : id === 'dawn' || id === 'dusk' ? <Tile size={size} cell={id === 'dawn' ? 0 : 1} accent="#000" />
      : cover ? <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} />
      : ids ? Array.from({ length: 4 }, (_, i) => <View key={i} style={s.tile}>
        {art[i] ? <Art id={art[i]} size={size / 2} /> :
          <Tile cell={i % 2 ? 'arc' : 'dots'} size={size / 2} accent={i === 3 ? '#142347' : accent} />}
      </View>)
      : !tiles ? <View style={[StyleSheet.absoluteFill, s.center, { backgroundColor: accent }]}>
        <Icon name="musical-notes" color="white" size={size * .5} /></View>
      : tiles.map((cell, i) => <View key={i} style={s.tile}>
        <Tile size={size / 2} cell={cell} accent={id === 'genre' ? '#e82872' : '#2121ff'} />
      </View>)}
  </View>;
}

export function Primary({ label, press, icon = 'play', disabled, testID }: {
  label: string; press: () => void; icon?: Glyph; disabled?: boolean; testID?: string;
}) {
  const { colors } = useOtofy();
  return <Pressable accessibilityRole="button" testID={testID} onPress={press} disabled={disabled}
    style={({ pressed }) => [s.primary, { backgroundColor: colors.primary, opacity: pressed || disabled ? .5 : 1 }]}>
    <Icon name={icon} color={colors.onPrimary} size={18} />
    <Label weight="bold" size={15} style={{ color: colors.onPrimary, flexShrink: 1 }}>{label}</Label>
  </Pressable>;
}

export const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  space: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  grow: { flex: 1 },
  content: { width: '100%', maxWidth: 620, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 24 },
  icon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  primary: { alignItems: 'center', justifyContent: 'center', minHeight: 48, borderRadius: 28,
    flexDirection: 'row', paddingHorizontal: 18, paddingVertical: 8, gap: 7 },
  tile: { width: '50%', height: '50%', overflow: 'hidden' },
  dots: { flexWrap: 'wrap', flexDirection: 'row', width: '66%', height: '66%', justifyContent: 'space-between', alignContent: 'space-between' },
  dot: { width: '25%', height: '25%', borderRadius: 50, backgroundColor: 'white' },
  arc: { width: '100%', height: '100%', backgroundColor: '#fff', borderTopLeftRadius: 200 },
});
