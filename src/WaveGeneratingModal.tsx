import { useEffect, useState } from 'react';
import { Animated, Easing, Image, Modal, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CURATED_AVATAR_MAP } from './ArtistPickerModal';
import { useOtofy } from './context';
import { Icon, Label, s } from './ui';

export type WaveStep = 'analyzing' | 'matching' | 'flow' | 'done';

export function WaveGeneratingModal({
  visible,
  step,
  progress,
  artists,
  avatars,
  onCancel,
}: {
  visible: boolean;
  step: WaveStep;
  progress: number;
  artists: string[];
  avatars: Record<string, string>;
  onCancel: () => void;
}) {
  const { colors, prefs } = useOtofy();
  const ru = prefs.language === 'ru';
  const [pulse] = useState(() => new Animated.Value(1));
  const [bars] = useState(() => [0.4, 0.8, 1, 0.65, 0.35].map(v => new Animated.Value(v)));

  useEffect(() => {
    if (!visible || prefs.reducedMotion) return;
    const pAnim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.08, duration: 700, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    const barAnims = bars.map((bar, idx) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(bar, {
            toValue: 1,
            duration: 320 + idx * 70,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(bar, {
            toValue: 0.25,
            duration: 320 + idx * 70,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
        ])
      )
    );
    pAnim.start();
    barAnims.forEach(a => a.start());
    return () => {
      pAnim.stop();
      barAnims.forEach(a => a.stop());
    };
  }, [visible, prefs.reducedMotion, pulse, bars]);

  const stepText =
    step === 'analyzing'
      ? ru
        ? 'Анализируем любимых артистов...'
        : 'Analyzing your favorite artists...'
      : step === 'matching'
        ? ru
          ? 'Подбираем треки и фирменное звучание...'
          : 'Finding matching tracks and signature sounds...'
        : step === 'flow'
          ? ru
            ? 'Калибруем бесконечный персональный поток...'
            : 'Calibrating endless personal flow...'
          : ru
            ? 'Моя волна готова! Запускаем...'
            : 'My Wave is ready! Starting playback...';

  return (
    <Modal visible={visible} transparent animationType={prefs.reducedMotion ? 'none' : 'fade'} onRequestClose={onCancel}>
      <SafeAreaView
        style={[
          s.grow,
          s.center,
          {
            backgroundColor: colors.dark ? 'rgba(4,4,6,0.96)' : 'rgba(238,242,247,0.97)',
            paddingHorizontal: 28,
            gap: 18,
          },
        ]}
      >
        <Animated.View
          style={[
            s.center,
            {
              width: 88,
              height: 88,
              borderRadius: 28,
              backgroundColor: colors.primary,
              transform: [{ scale: pulse }],
              boxShadow: colors.dark ? undefined : '0px 14px 36px rgba(28,48,97,0.28)',
            },
          ]}
        >
          <Icon name="pulse" size={42} color={colors.onPrimary} />
        </Animated.View>

        <View style={[s.row, { height: 26, gap: 5, alignItems: 'center' }]}>
          {bars.map((bar, i) => (
            <Animated.View
              key={i}
              style={{
                width: 4,
                height: 24,
                borderRadius: 2,
                backgroundColor: colors.ink,
                transform: [{ scaleY: bar }],
              }}
            />
          ))}
        </View>

        <View style={[s.center, { gap: 6 }]}>
          <Label weight="heavy" size={26} style={{ textAlign: 'center' }}>
            {ru ? 'Собираем Мою волну' : 'Creating Your Wave'}
          </Label>
          <Label muted size={14} style={{ textAlign: 'center', minHeight: 40 }}>
            {stepText}
          </Label>
        </View>

        <View style={{ width: '100%', maxWidth: 320, gap: 8 }}>
          <View style={s.space}>
            <View style={[s.row, { gap: 5 }]}>
              <Icon name="sparkles" size={13} color={colors.ink} />
              <Label muted size={12} weight="bold">
                {ru ? 'Персональный поток' : 'Personal Stream'}
              </Label>
            </View>
            <Label weight="mono" size={12} style={{ color: colors.ink }}>
              {Math.round(progress)}%
            </Label>
          </View>
          <View style={{ height: 7, borderRadius: 4, backgroundColor: colors.rail, overflow: 'hidden' }}>
            <View style={{ width: `${Math.min(100, Math.max(8, progress))}%`, height: '100%', backgroundColor: colors.primary, borderRadius: 4 }} />
          </View>
        </View>

        {artists.length > 0 && (
          <View style={[s.row, { flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 6 }]}>
            {artists.slice(0, 5).map(name => {
              const photo = avatars[name] || CURATED_AVATAR_MAP[name.toLowerCase()];
              return (
                <View
                  key={name}
                  style={[
                    s.row,
                    {
                      paddingLeft: photo ? 4 : 10,
                      paddingRight: 10,
                      paddingVertical: 4,
                      borderRadius: 999,
                      gap: 6,
                      backgroundColor: colors.panel,
                      borderWidth: 1,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  {photo && <Image source={{ uri: photo }} style={{ width: 22, height: 22, borderRadius: 11 }} />}
                  <Label size={12} weight="bold">{name}</Label>
                </View>
              );
            })}
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}
