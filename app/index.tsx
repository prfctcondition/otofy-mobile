import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import player, { type Action, type PlaybackState } from '../modules/otofy-player';

const tracks = ['Dawn', 'Dusk'];
const time = (ms: number) => '0:' + String(Math.floor(ms / 1000)).padStart(2, '0');

function Artwork({ night }: { night: boolean }) {
  const accent = night ? '#e95187' : '#3035ff';
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={s.cover}>
      <View style={[s.tile, { backgroundColor: accent }]}>
        <View style={s.orb} />
      </View>
      <View style={[s.tile, { backgroundColor: '#fafafa' }]}>
        <View style={s.dots}>
          {Array.from({ length: 9 }, (_, i) => <View key={i} style={s.dot} />)}
        </View>
      </View>
      <View style={[s.tile, { backgroundColor: '#19191d' }]}>
        <Ionicons name="pulse" color="white" size={66} />
      </View>
      <View style={[s.tile, { backgroundColor: accent }]}>
        <View style={s.arc} />
      </View>
    </View>
  );
}

export default function Home() {
  const [state, setState] = useState<PlaybackState>();
  const [failure, setFailure] = useState('');
  const [seekWidth, setSeekWidth] = useState(1);
  function connect() {
    player.connect().catch(() => setFailure('Не удалось подключиться'));
  }
  useEffect(() => {
    const changes = player.addListener('state', next => {
      setState(old => old && old.revision > next.revision ? old : next);
      setFailure('');
    });
    const errors = player.addListener('failure', ({ message }) => setFailure(message));
    connect();
    return () => { changes.remove(); errors.remove(); };
  }, []);

  function send(action: Action, value = 0) {
    player.command(action, value).catch(() => setFailure('Команда не выполнена'));
  }
  const night = state?.id === 'dusk';
  const duration = state?.duration ?? 16000;
  const position = Math.min(state?.position ?? 0, duration);
  const disabled = !state || !!failure;

  return (
    <SafeAreaView style={s.screen}>
      <ScrollView contentContainerStyle={s.body}>
        <View style={[s.row, { paddingRight: __DEV__ ? 50 : 0 }]}>
          <Text style={s.brand}>otofy</Text>
          <Text style={s.meta}>Локальные треки</Text>
        </View>
        <Artwork night={night} />
        <Text style={s.title}>{state?.title || 'Подключение…'}</Text>
        <Text style={s.meta}>Otofy</Text>
        <Pressable disabled={disabled} accessibilityRole="adjustable" accessibilityLabel="Позиция"
          accessibilityValue={{ min: 0, max: duration, now: position }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={e => send('seek', position + (e.nativeEvent.actionName === 'increment' ? 2000 : -2000))}
          onPress={e => send('seek', duration * e.nativeEvent.locationX / seekWidth)}
          onLayout={e => setSeekWidth(Math.max(1, e.nativeEvent.layout.width))} style={s.seek}>
          <View pointerEvents="none" style={s.rail}>
            <View style={[s.fill, { width: `${100 * position / duration}%` }]} />
          </View>
        </Pressable>
        <View style={[s.row, { marginTop: -10 }]} pointerEvents="none">
          <Text style={s.time}>{time(position)}</Text><Text style={s.time}>{time(duration)}</Text>
        </View>
        <View style={s.controls}>
          <Pressable style={s.control} accessibilityRole="button" accessibilityLabel="Назад"
            disabled={disabled} onPress={() => send('previous')}>
            <Ionicons name="play-skip-back" size={28} color="white" />
          </Pressable>
          <Pressable style={s.play} accessibilityRole="button" accessibilityLabel={state?.playing ? 'Пауза' : 'Играть'}
            disabled={disabled} onPress={() => send(state?.playing ? 'pause' : 'play')}>
            <Ionicons name={state?.playing ? 'pause' : 'play'} size={32} color="black" />
          </Pressable>
          <Pressable style={s.control} accessibilityRole="button" accessibilityLabel="Далее"
            disabled={disabled || night} onPress={() => send('next')}>
            <Ionicons name="play-skip-forward" size={28} color={night ? '#555' : 'white'} />
          </Pressable>
        </View>
        {!!failure && <Pressable style={s.retry} onPress={connect} accessibilityRole="button">
          <Text style={s.meta}>{failure} · Повторить</Text>
        </Pressable>}
        {state?.error && <Text style={s.meta}>{state.error} · Нажмите «Играть» для повтора</Text>}
        <Text style={s.heading}>Очередь</Text>
        {tracks.map((title, index) => (
          <Pressable key={title} accessibilityRole="button" accessibilityLabel={'0' + (index + 1) + ', ' + title} disabled={disabled}
            style={[s.track, state?.title === title && s.active]} onPress={() => send('select', index)}>
            <Text style={s.meta}>0{index + 1}</Text>
            <Text style={s.trackName}>{title}</Text>
            {state?.title === title && <Ionicons name={state.playing ? 'volume-high' : 'pause'} size={18} color="white" />}
            <Text style={s.time}>0:16</Text>
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const center = { alignItems: 'center', justifyContent: 'center' } as const;
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  body: { paddingHorizontal: 24, paddingVertical: 12, maxWidth: 520, width: '100%', alignSelf: 'center' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { color: '#fff', fontSize: 28, fontWeight: '900', letterSpacing: -1 },
  meta: { color: '#bbb', fontSize: 15 },
  cover: { alignSelf: 'center', width: '68%', maxWidth: 248, aspectRatio: 1, flexDirection: 'row', flexWrap: 'wrap',
    borderRadius: 12, overflow: 'hidden', marginVertical: 24 },
  tile: { ...center, width: '50%', height: '50%' },
  orb: { width: '63%', aspectRatio: 1, backgroundColor: '#fff', borderRadius: 100 },
  dots: { flexWrap: 'wrap', flexDirection: 'row', width: '66%', height: '66%', justifyContent: 'space-between', alignContent: 'space-between' },
  dot: { width: '26%', height: '26%', borderRadius: 20, backgroundColor: '#111' },
  arc: { width: '100%', height: '100%', backgroundColor: '#fff', borderTopLeftRadius: 160 },
  title: { color: 'white', fontSize: 34, fontWeight: '800', letterSpacing: -1 },
  seek: { height: 48, justifyContent: 'center' },
  rail: { height: 4, borderRadius: 4, backgroundColor: '#37373b' },
  fill: { height: 4, borderRadius: 4, backgroundColor: 'white' },
  time: { color: '#bbb', fontVariant: ['tabular-nums'], fontSize: 13 },
  controls: { ...center, flexDirection: 'row', gap: 30, marginVertical: 12 },
  control: { ...center, width: 52, height: 52 },
  play: { ...center, width: 68, height: 68, backgroundColor: 'white', borderRadius: 34 },
  retry: { ...center, minHeight: 48 },
  heading: { color: 'white', fontSize: 20, fontWeight: '700', marginVertical: 12 },
  track: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 56, paddingHorizontal: 14, borderRadius: 12 },
  active: { backgroundColor: '#19191c' },
  trackName: { flex: 1, color: 'white', fontWeight: '600', fontSize: 16 },
});
