import { router } from 'expo-router';
import { useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useOtofy, positionStore } from './context';
import { clock, title, tracks, type Track } from './model';
import { Art, Button, Icon, Label, s } from './ui';

export function Like({ id }: { id: Track }) {
  const { prefs, like, t } = useOtofy();
  const liked = prefs.liked.includes(id);
  return <Button name={liked ? 'heart' : 'heart-outline'} color={liked ? '#F43F5E' : undefined}
    label={liked ? t.unlike : t.like} press={() => like(id)} />;
}

export function Progress({ compact = false }: { compact?: boolean }) {
  const { colors, t, send, ready } = useOtofy();
  const { position, duration } = useSyncExternalStore(positionStore.subscribe, positionStore.get);
  const [width, setWidth] = useState(1);
  const rail = <View pointerEvents="none" style={{ backgroundColor: colors.rail, height: compact ? 3 : 5, borderRadius: 4 }}>
    <View style={{ width: `${100 * position / duration}%`, height: '100%', backgroundColor: colors.ink, borderRadius: 4 }}>
      {!compact && <View style={[styles.thumb, { backgroundColor: colors.ink }]} />}
    </View>
  </View>;
  if (compact) return rail;
  return <>
    <Pressable disabled={!ready} style={{ height: 48, justifyContent: 'center' }}
      accessibilityRole="adjustable" accessibilityLabel={t.seek}
      accessibilityValue={{ min: 0, max: duration, now: position, text: clock(position) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={e => send('seek', position + (e.nativeEvent.actionName === 'increment' ? 2000 : -2000))}
      onLayout={e => setWidth(Math.max(1, e.nativeEvent.layout.width))}
      onPress={e => send('seek', duration * e.nativeEvent.locationX / width)}>{rail}</Pressable>
    <View style={[s.space, { marginTop: -8 }]} pointerEvents="none">
      <Label muted weight="mono" size={13}>{clock(position)}</Label>
      <Label muted weight="mono" size={13}>{clock(duration)}</Label>
    </View>
  </>;
}

export function Issue() {
  const { message, retry, t, colors } = useOtofy();
  if (!message) return null;
  return <Pressable accessibilityRole="button" onPress={retry} style={[s.row, styles.item, { backgroundColor: colors.raised }]}>
    <Icon name="alert-circle-outline" />
    <Label style={s.grow} size={14} accessibilityLiveRegion="polite">{message}</Label>
    <Label weight="bold" size={14}>{t.retry}</Label>
  </Pressable>;
}

export function Mini() {
  const { colors, t, status, ready, toggle } = useOtofy();
  return <View style={{ marginHorizontal: 10 }}>
    <Issue />
    {status ? <View style={[styles.mini, { backgroundColor: colors.raised, borderColor: colors.border }]}>
      <View style={s.row}>
        <Pressable accessibilityRole="button" testID="mini-open" accessibilityLabel={t.show + ', ' + title[status.id]}
          onPress={() => router.navigate('/player')} style={[s.grow, s.row, { gap: 10, minHeight: 50 }]}>
          <Art id={status.id} size={43} />
          <View style={s.grow}>
            <Label weight="bold" numberOfLines={1} size={15}>{title[status.id]}</Label>
            <Label muted numberOfLines={1} size={13}>Otofy</Label>
          </View>
        </Pressable>
        <Like id={status.id} />
        {status.buffering ? <ActivityIndicator style={s.icon} color={colors.ink} /> :
          <Button testID="mini-toggle" name={status.playing ? 'pause' : 'play'} label={status.playing ? t.pause : t.play}
            disabled={!ready} press={toggle} />}
      </View>
      <Progress compact />
    </View> : <Label muted style={{ padding: 8 }}>{t.connecting}</Label>}
  </View>;
}

export function TrackRow({ id, queue = false }: { id: Track; queue?: boolean }) {
  const { colors, status, select, setMenu, ready, t } = useOtofy();
  const current = status?.id === id;
  return <View style={[s.row, { borderRadius: 12, backgroundColor: current ? colors.raised : 'transparent' }]}>
    <Pressable accessibilityRole="button" testID={'track-' + id} disabled={!ready} onPress={() => select(id)}
      accessibilityLabel={'0' + (tracks.indexOf(id) + 1) + ', ' + title[id]}
      onLongPress={queue ? undefined : () => setMenu(id)}
      style={({ pressed }) => [s.row, s.grow, { minHeight: 68, padding: 8, gap: 12, opacity: pressed ? .55 : 1 }]}>
      <Art id={id} size={48} />
      <View style={s.grow}>
        <Label weight="bold">{title[id]}</Label>
        <Label muted size={13}>Otofy · 0:16</Label>
      </View>
      {current && status.playing && <Icon name="volume-high" size={18} />}
    </Pressable>
    <Like id={id} />
    {!queue && <Button name="ellipsis-horizontal" label={t.more + ', ' + title[id]} press={() => setMenu(id)} />}
  </View>;
}

export function ActionSheet() {
  const { colors, t, menu, setMenu, prefs, like, select, ready } = useOtofy();
  const insets = useSafeAreaInsets();
  if (!menu) return null;
  const close = () => setMenu(null);
  const liked = menu !== 'queue' && prefs.liked.includes(menu);
  return <Modal transparent statusBarTranslucent animationType={prefs.reducedMotion ? 'none' : 'slide'}
    onRequestClose={close}>
    <View style={styles.overlay}>
      <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={close} />
      <View style={[styles.sheet, { backgroundColor: colors.sheet, paddingBottom: 16 + insets.bottom }]}>
        <View style={[styles.handle, { backgroundColor: colors.rail }]} />
        <View style={s.space}>
          <Label size={22} weight="heavy" style={s.grow}>{menu === 'queue' ? t.queue : title[menu]}</Label>
          <Button name="close" label={t.close} press={close} />
        </View>
        <ScrollView>
          {menu === 'queue' ? tracks.map(id => <TrackRow key={id} id={id} queue />) : <>
            <View style={[s.row, { gap: 12, marginVertical: 12 }]}>
              <Art id={menu} size={58} />
              <View style={s.grow}><Label weight="bold">Otofy</Label>
                <Label muted size={14}>{t.local} · WAV · 0:16</Label></View>
            </View>
            <Pressable style={[s.row, styles.item]} accessibilityRole="button" disabled={!ready} onPress={() => select(menu)}>
              <Icon name="play" /><Label style={s.grow}>{t.playNow}</Label>
            </Pressable>
            <Pressable style={[s.row, styles.item]} accessibilityRole="button" onPress={() => { like(menu); close(); }}>
              <Icon name={liked ? 'heart' : 'heart-outline'} color={liked ? '#F43F5E' : colors.ink} />
              <Label style={s.grow}>{liked ? t.unlike : t.like}</Label>
            </Pressable>
            <Pressable style={[s.row, styles.item]} accessibilityRole="button" onPress={() => setMenu('queue')}>
              <Icon name="list" /><Label style={s.grow}>{t.queue}</Label>
            </Pressable>
            <Pressable style={[s.row, styles.item]} accessibilityRole="button" onPress={() => {
              close();
              void Share.share({ message: 'Otofy — ' + title[menu] });
            }}>
              <Icon name="share-social-outline" /><Label style={s.grow}>{t.share}</Label>
            </Pressable>
          </>}
        </ScrollView>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  mini: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6, gap: 3 },
  thumb: { position: 'absolute', right: -7, top: -4, width: 14, height: 14, borderRadius: 7 },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0008' },
  sheet: { paddingHorizontal: 20, paddingTop: 10, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '85%' },
  handle: { width: 40, height: 4, alignSelf: 'center', borderRadius: 4, marginBottom: 10 },
  item: { minHeight: 56, padding: 10, gap: 14, borderRadius: 12 },
});
