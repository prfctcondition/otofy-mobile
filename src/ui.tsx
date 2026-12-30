import { distinctCovers, type Artwork } from './mosaic';
import { useMemo, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { type ComponentProps, type PropsWithChildren } from 'react';
import {
  Animated,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type PressableProps,
  type StyleProp,
  type TextProps,
  type ViewStyle,
} from 'react-native';
import { useOtofy } from './context';

export type Glyph = ComponentProps<typeof Ionicons>['name'];

export function SpringPressable({
  children,
  style,
  scaleTo = 0.95,
  disabled,
  onPressIn,
  onPressOut,
  ...rest
}: PressableProps & { scaleTo?: number; style?: StyleProp<ViewStyle> }) {
  const { prefs } = useOtofy();
  const [scale] = useState(() => new Animated.Value(1));
  const animate = (to: number) => {
    if (prefs.reducedMotion) return;
    Animated.spring(scale, { toValue: to, speed: 46, bounciness: 6, useNativeDriver: true }).start();
  };
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        {...rest}
        disabled={disabled}
        onPressIn={e => {
          if (!disabled) animate(scaleTo);
          onPressIn?.(e);
        }}
        onPressOut={e => {
          animate(1);
          onPressOut?.(e);
        }}
        style={style}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

export function Icon({ name, color, size = 22 }: { name: Glyph; color?: string; size?: number }) {
  const { colors } = useOtofy();
  return <Ionicons accessible={false} name={name} color={color ?? colors.ink} size={size} />;
}

export function Button({
  name,
  label,
  press,
  color,
  size,
  disabled,
  testID,
}: {
  name: Glyph;
  label: string;
  press: () => void;
  color?: string;
  size?: number;
  disabled?: boolean;
  testID?: string;
}) {
  return (
    <SpringPressable
      testID={testID}
      accessibilityLabel={label}
      accessibilityRole="button"
      disabled={disabled}
      onPress={press}
      scaleTo={0.88}
      style={[s.icon, { opacity: disabled ? 0.4 : 1 }]}
    >
      <Icon name={name} color={color} size={size} />
    </SpringPressable>
  );
}

export function Label({
  children,
  size = 15,
  weight = 'regular',
  muted,
  style,
  ...rest
}: TextProps & {
  size?: number;
  weight?: 'regular' | 'bold' | 'heavy' | 'mono';
  muted?: boolean;
}) {
  const { prefs, colors, fontsReady } = useOtofy();
  const latin = typeof children === 'string' ? !/[а-яё]/i.test(children) : prefs.language === 'en';
  const font = weight === 'mono' ? 'timer' : (latin ? 'jakarta' : 'inter') + weight;
  const tracking = size >= 26 ? -0.6 : size >= 18 ? -0.3 : -0.1;
  return (
    <Text
      {...rest}
      style={[
        {
          color: muted ? colors.muted : colors.ink,
          fontSize: size,
          fontFamily: fontsReady ? font : undefined,
          includeFontPadding: false,
          lineHeight: Math.ceil(size * (size >= 26 ? 1.18 : 1.32)),
          letterSpacing: tracking,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

export function Heading({ children }: PropsWithChildren) {
  return (
    <Label weight="heavy" size={20} style={{ marginTop: 18, marginBottom: 10 }}>
      {children}
    </Label>
  );
}

export function GlassCard({
  children,
  style,
  elevated = false,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle>; elevated?: boolean }>) {
  const { colors } = useOtofy();
  return (
    <View
      style={[
        {
          backgroundColor: elevated ? colors.raised : colors.panel,
          borderWidth: 1,
          borderColor: elevated ? colors.borderStrong : colors.border,
          borderRadius: 20,
          boxShadow: colors.dark ? undefined : '0px 8px 24px rgba(15,23,42,0.06)',
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Background() {
  const { colors } = useOtofy();
  const { width, height } = useWindowDimensions();
  const diameter = Math.min(width * 1.15, 640);
  return (
    <View
      style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg, overflow: 'hidden' }]}
      pointerEvents="none"
    >
      {!colors.dark &&
        [
          { x: 0.12, y: 0.06, paint: '#6366f130, #38bdf814 50%', alpha: 0.55 },
          { x: 0.88, y: 0.36, paint: '#38bdf826, #818cf810 50%', alpha: 0.45 },
          { x: 0.82, y: 0.92, paint: '#c084fc24, #818cf80d 50%', alpha: 0.45 },
        ].map(({ x, y, paint, alpha }) => (
          <View
            key={x}
            style={{
              position: 'absolute',
              width: diameter,
              height: diameter,
              top: height * y - diameter / 2,
              left: width * x - diameter / 2,
              opacity: alpha,
              backgroundImage: 'radial-gradient(circle closest-side, ' + paint + ', transparent)',
            }}
          />
        ))}
    </View>
  );
}

const scenePalette: Record<Artwork, { from: string; to: string; icon: Glyph }> = {
  wave: { from: '#142347', to: '#09090b', icon: 'pulse' },
  weekly: { from: '#312e81', to: '#0f172a', icon: 'sparkles' },
  daily: { from: '#1e293b', to: '#09090b', icon: 'disc-outline' },
  hyperpop: { from: '#db2777', to: '#18181b', icon: 'flash' },
  sugar: { from: '#e11d48', to: '#1e1b4b', icon: 'sparkles' },
  glitch: { from: '#7c3aed', to: '#0f172a', icon: 'radio' },
  night: { from: '#1e3a8a', to: '#09090b', icon: 'moon' },
};

// Desktop-aligned artwork tile: renders real 2x2 covers when available,
// or a clean desktop-style gradient card with a vector icon (no sprite sheet).
export function Mosaic({
  kind,
  size,
  covers = [],
  tile = false,
}: {
  tile?: boolean;
  kind: Artwork;
  size: number;
  covers?: string[];
}) {
  const height = tile ? Math.round(size * 0.72) : size;
  const theme = scenePalette[kind] ?? scenePalette.daily;
  const radius = tile ? 16 : 16;

  if (covers.length >= 4 && !tile) {
    return (
      <View
        style={{
          width: size,
          height,
          overflow: 'hidden',
          borderRadius: radius,
          flexDirection: 'row',
          flexWrap: 'wrap',
          backgroundColor: theme.to,
        }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {covers.slice(0, 4).map((uri, idx) => (
          <Image
            key={uri + idx}
            source={{ uri }}
            fadeDuration={0}
            resizeMode="cover"
            style={{ width: '50%', height: '50%' }}
          />
        ))}
      </View>
    );
  }

  if (covers.length >= 1 && !tile) {
    return (
      <View
        style={{
          width: size,
          height,
          overflow: 'hidden',
          borderRadius: radius,
          backgroundColor: theme.to,
        }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Image source={{ uri: covers[0] }} fadeDuration={0} resizeMode="cover" style={StyleSheet.absoluteFill} />
      </View>
    );
  }

  return (
    <View
      style={[
        s.center,
        {
          width: size,
          height,
          overflow: 'hidden',
          borderRadius: radius,
          backgroundColor: theme.from,
          backgroundImage: `linear-gradient(135deg, ${theme.from}, ${theme.to})`,
        },
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View
        style={{
          position: 'absolute',
          width: size * 0.85,
          height: size * 0.85,
          borderRadius: size,
          right: -size * 0.25,
          top: -size * 0.25,
          backgroundColor: 'rgba(255,255,255,0.08)',
        }}
      />
      <Icon name={theme.icon} color="rgba(255,255,255,0.92)" size={Math.round(Math.min(size, height) * 0.36)} />
    </View>
  );
}

export function Art({ id, size, ids }: { id: string; size: number; ids?: string[] }) {
  const { songs, history, colors } = useOtofy();
  const cover = songs[id]?.cover;
  const images = useMemo(() => (ids ? distinctCovers(ids, songs, history) : []), [ids, songs, history]);
  const palette: [string, string][] = [
    ['#1e293b', '#0f172a'],
    ['#312e81', '#0f172a'],
    ['#134e4a', '#09090b'],
    ['#4c1d95', '#09090b'],
    ['#881337', '#09090b'],
  ];
  const [from, to] = palette[id.charCodeAt(0) % palette.length] ?? palette[0];
  const system = id === 'liked' || id === 'history' || id === 'downloads' || id === 'wave' || id === 'discover';
  const radius = size >= 96 ? 18 : size >= 54 ? 12 : 11;

  if (!system && ids && images.length > 0) {
    if (images.length >= 4) {
      return (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            width: size,
            height: size,
            borderRadius: radius,
            overflow: 'hidden',
            flexDirection: 'row',
            flexWrap: 'wrap',
            backgroundColor: to,
          }}
        >
          {images.slice(0, 4).map((uri, idx) => (
            <Image key={uri + idx} source={{ uri }} style={{ width: '50%', height: '50%' }} resizeMode="cover" />
          ))}
        </View>
      );
    }
    return (
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ width: size, height: size, borderRadius: radius, overflow: 'hidden', backgroundColor: to }}
      >
        <Image source={{ uri: images[0] }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      </View>
    );
  }

  if (system) {
    // All system icons (Liked, Discover Weekly, History, Downloads, My Wave) use the exact app accent
    const bg = colors.primary;
    const iconColor = colors.onPrimary;
    const glyph: Glyph =
      id === 'liked'
        ? 'heart'
        : id === 'discover'
          ? 'sparkles'
          : id === 'history'
            ? 'time-outline'
            : id === 'downloads'
              ? 'download-outline'
              : 'pulse';
    return (
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[
          s.center,
          {
            overflow: 'hidden',
            width: size,
            height: size,
            borderRadius: radius,
            backgroundColor: bg,
          },
        ]}
      >
        <Icon name={glyph} color={iconColor} size={Math.round(size * 0.44)} />
      </View>
    );
  }

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        s.center,
        {
          overflow: 'hidden',
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: from,
          backgroundImage: cover ? undefined : `linear-gradient(135deg, ${from}, ${to})`,
        },
      ]}
    >
      {cover ? (
        <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : (
        <Icon name="musical-notes" color="rgba(255,255,255,0.85)" size={Math.round(size * 0.44)} />
      )}
    </View>
  );
}

export function SquareButton({
  name,
  label,
  press,
  disabled,
  testID,
}: {
  name: Glyph;
  label: string;
  press: () => void;
  disabled?: boolean;
  testID?: string;
}) {
  const { colors } = useOtofy();
  return (
    <SpringPressable
      testID={testID}
      accessibilityLabel={label}
      accessibilityRole="button"
      disabled={disabled}
      onPress={press}
      scaleTo={0.92}
      style={[
        s.center,
        {
          borderRadius: 14,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.chip,
          height: 44,
          width: 48,
          opacity: disabled ? 0.45 : 1,
        },
      ]}
    >
      <Icon name={name} size={20} />
    </SpringPressable>
  );
}

export function SecondaryButton({
  label,
  press,
  icon,
  disabled,
  testID,
}: {
  label: string;
  press: () => void;
  icon?: Glyph;
  disabled?: boolean;
  testID?: string;
}) {
  const { colors } = useOtofy();
  return (
    <SpringPressable
      accessibilityRole="button"
      testID={testID}
      onPress={press}
      disabled={disabled}
      scaleTo={0.94}
      style={[
        s.center,
        s.row,
        {
          minHeight: 42,
          borderRadius: 999,
          paddingHorizontal: 14,
          paddingVertical: 8,
          gap: 6,
          backgroundColor: colors.chip,
          borderWidth: 1,
          borderColor: colors.border,
          opacity: disabled ? 0.5 : 1,
        },
      ]}
    >
      {icon && <Icon name={icon} size={16} color={colors.ink} />}
      <Label weight="bold" size={13} style={{ flexShrink: 1 }}>
        {label}
      </Label>
    </SpringPressable>
  );
}

export function Pill({
  label,
  press,
  disabled,
  testID,
  wide,
  icon = 'play',
}: {
  label: string;
  press: () => void;
  disabled?: boolean;
  testID?: string;
  wide?: boolean;
  icon?: Glyph;
}) {
  const { colors } = useOtofy();
  return (
    <SpringPressable
      testID={testID}
      accessibilityRole="button"
      disabled={disabled}
      onPress={press}
      scaleTo={0.94}
      style={[
        s.center,
        s.row,
        {
          backgroundColor: colors.primary,
          borderRadius: 999,
          paddingHorizontal: wide ? 24 : 18,
          minWidth: wide ? 128 : 104,
          minHeight: 44,
          paddingVertical: 8,
          gap: 7,
          opacity: disabled ? 0.5 : 1,
          flexShrink: 1,
          boxShadow: colors.dark ? undefined : '0px 6px 18px rgba(28,48,97,0.22)',
        },
      ]}
    >
      <Icon name={icon} color={colors.onPrimary} size={16} />
      <Label weight="heavy" size={14} style={{ color: colors.onPrimary, flexShrink: 1 }}>
        {label}
      </Label>
    </SpringPressable>
  );
}

export function Primary({
  label,
  press,
  icon = 'play',
  disabled,
  testID,
}: {
  label: string;
  press: () => void;
  icon?: Glyph;
  disabled?: boolean;
  testID?: string;
}) {
  const { colors } = useOtofy();
  return (
    <SpringPressable
      accessibilityRole="button"
      testID={testID}
      onPress={press}
      disabled={disabled}
      scaleTo={0.95}
      style={[
        s.primary,
        {
          backgroundColor: colors.primary,
          opacity: disabled ? 0.5 : 1,
          boxShadow: colors.dark ? undefined : '0px 6px 16px rgba(28,48,97,0.18)',
        },
      ]}
    >
      <Icon name={icon} color={colors.onPrimary} size={17} />
      <Label weight="bold" size={14} style={{ color: colors.onPrimary, flexShrink: 1 }}>
        {label}
      </Label>
    </SpringPressable>
  );
}

export const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  space: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  grow: { flex: 1 },
  content: { width: '100%', maxWidth: 620, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 28 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  primary: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
    borderRadius: 999,
    flexDirection: 'row',
    paddingHorizontal: 18,
    paddingVertical: 9,
    gap: 8,
  },
});
