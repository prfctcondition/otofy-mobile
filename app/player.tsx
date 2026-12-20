import { router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useOtofy } from '../src/context';
import { title } from '../src/model';
import { Issue, Like, Progress } from '../src/transport';
import { Art, Background, Button, Icon, Label, s } from '../src/ui';

export default function Player() {
  const { status, t, colors, setMenu, toggle, send, ready } = useOtofy();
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
              <Label size={32} weight="heavy" style={s.grow}>{title[status.id]}</Label>
              <Like id={status.id} />
            </View>
            <Label size={18} muted>Otofy</Label>
            <Progress />
          </View>
          <View style={[s.row, s.center, { gap: 30 }]}>
            <Button name="play-skip-back" size={30} label={t.previous} press={() => send('previous')} disabled={!ready} />
            <Pressable accessibilityLabel={status.playing ? t.pause : t.play} accessibilityRole="button"
              disabled={!ready} onPress={toggle} style={({ pressed }) => [s.center, { backgroundColor: colors.primary,
                height: 76, width: 76, borderRadius: 38, opacity: pressed ? .7 : 1 }]}>
              {status.buffering ? <ActivityIndicator color={colors.onPrimary} /> :
                <Icon name={status.playing ? 'pause' : 'play'} size={36} color={colors.onPrimary} />}
            </Pressable>
            <Button name="play-skip-forward" size={30} label={t.next} press={() => send('next')}
              disabled={!ready || status.id === 'dusk'} />
          </View>
          <Pressable style={[s.row, s.center, { gap: 10, minHeight: 56 }]} accessibilityRole="button"
            onPress={() => setMenu('queue')}>
            <Icon name="list" /><Label weight="bold">{t.queue}</Label>
          </Pressable>
        </>}
      </ScrollView>
    </SafeAreaView>
  </View>;
}
