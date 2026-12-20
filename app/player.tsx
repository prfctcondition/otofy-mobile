import { Wave } from '../src/OnlinePanel';
import { Lyrics } from '../src/Lyrics';
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useOtofy } from '../src/context';

import { Issue, Like, Progress } from '../src/transport';
import { Art, Background, Button, Icon, Label, s } from '../src/ui';

export default function Player() {
  const { status, t, colors, setMenu, toggle, send, ready, songs, edit, queue } = useOtofy();
  const { width, height } = useWindowDimensions();
  return <View style={s.grow}>
    <Background />
    <SafeAreaView style={s.grow}>
      <ScrollView contentContainerStyle={[s.content, { flexGrow: 1, justifyContent: 'space-between', gap: 18 }]}>
        <View style={[s.space, { paddingRight: __DEV__ ? 44 : 0 }]}>
          <Button name="chevron-down" label={t.back} press={() => router.back()} />
          <Label size={15} style={{ flexShrink: 1 }} weight="bold">{t.player}</Label>
          <Button name="ellipsis-horizontal" label={t.more} press={() => status && setMenu(status.id)} />
        </View>
        <Issue />
        {status && <>
          <View style={s.center}><Art id={status.id} size={Math.min(width - 48, height * .42, 390)} /></View>
          <View>
            <View style={s.space}>
              <Label size={32} weight="heavy" style={s.grow}>{songs[status.id]?.title}</Label>
              <Like id={status.id} />
            </View>
            <Label size={18} muted>{songs[status.id]?.artist || t.unknown}</Label>
            <Progress />
          </View>
          <View style={[s.row, s.center, { justifyContent: 'space-between' }]}>
            <Button name="shuffle" label={t.shuffle} color={status.shuffle ? colors.ink : colors.muted}
              press={() => edit('shuffle')} />
            <Button name="play-skip-back" size={30} label={t.previous} press={() => send('previous')} disabled={!ready} />
            <Pressable accessibilityLabel={status.playing ? t.pause : t.play} accessibilityRole="button"
              disabled={!ready} onPress={toggle} style={({ pressed }) => [s.center, { backgroundColor: colors.primary,
                height: 76, width: 76, borderRadius: 38, opacity: pressed ? .7 : 1 }]}>
              {status.buffering ? <ActivityIndicator color={colors.onPrimary} /> :
                <Icon name={status.playing ? 'pause' : 'play'} size={36} color={colors.onPrimary} />}
            </Pressable>
            <Button name="play-skip-forward" size={30} label={t.next} press={() => send('next')}
              disabled={!ready || (status.index >= queue.length - 1 && status.repeat !== 2)} />
            <Pressable style={s.icon} accessibilityRole="button" accessibilityLabel={t.repeat[status.repeat]}
              onPress={() => edit('repeat')}>
              <Icon name="repeat" color={status.repeat ? colors.ink : colors.muted} />
              {status.repeat === 1 && <Label size={11}>1</Label>}
            </Pressable>
          </View>
          <Wave key={status.id} seed={status.id} />
          <Lyrics key={"lyrics"+status.id} id={status.id} />
          <Pressable style={[s.row, s.center, { gap: 10, minHeight: 56 }]} accessibilityRole="button"
            onPress={() => setMenu('queue')}>
            <Icon name="list" /><Label weight="bold">{t.queue} · {status.index + 1}/{queue.length}</Label>
          </Pressable>
        </>}
      </ScrollView>
    </SafeAreaView>
  </View>;
}
