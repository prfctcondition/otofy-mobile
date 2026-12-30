import { router } from 'expo-router';
import player from '../modules/otofy-player';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Alert, ActivityIndicator, Image, Keyboard, FlatList, useWindowDimensions, TextInput, Modal, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useOtofy, positionStore } from './context';
import * as db from './library';
import { clock } from './model';
import { eligible } from './downloads';
import { Art, Button, type Glyph, Icon, Label, SpringPressable, s } from './ui';

export function DownloadTrack({id,asRow=false,close}:{id:string;asRow?:boolean;close?:()=>void}) {
  const {songs,prefs,t,job,download,attach,colors}=useOtofy();
  const song=songs[id];
  if (!song) return null;
  const ru=prefs.language==='ru';
  const local=!!song.audioId || /^(file|content):/.test(song.uri);
  const title=local?t.local:ru?'Скачать трек':'Download track';
  const icon=local?'checkmark-circle':'download-outline';
  function press() {
    close?.();
    if (local) {
      Alert.alert(t.local,song.title,[
        {text:t.cancel,style:'cancel'},
        {text:ru?'Сохранить в Music/Otofy':'Save to Music/Otofy',onPress:()=>{
          player.exportAudio(song.audioId ?? id,song.title,song.artist)
            .then(()=>Alert.alert(ru?'Файл сохранён':'File saved','Music/Otofy'))
            .catch(()=>Alert.alert(t.failed,ru?'Для экспорта нужен Android 10 или новее и поддерживаемый формат.':'Export requires Android 10 or later and a supported format.'));
        }}
      ]);
      return;
    }
    if (job) {Alert.alert(job);return;}
    if (eligible(id)) {
      void download([{id,source:id.startsWith('YT:')?'YT':id.startsWith('SC:')?'SC':'Audius',title:song.title,artist:song.artist,
        duration:song.duration,cover:song.cover,url:''}]);
      return;
    }
    Alert.alert(title,ru?'Этот источник не предоставляет файл для скачивания. Для прослушивания без сети выберите свою копию трека.':
      'This source does not offer a file download. Choose your own audio file for offline playback.',[
        {text:t.cancel,style:'cancel'},{text:t.attach,onPress:()=>void attach(id)}
      ]);
  }
  return asRow?<Action icon={icon} text={title} press={press}/>:
    <Button testID="download-track" name={icon} label={title} color={local?colors.ink:colors.muted} press={press}/>;
}

export function Like({ id }: { id: string }) {
  const { liked: likes, like, t } = useOtofy();
  const liked = likes.includes(id);
  return <Button name={liked ? 'heart' : 'heart-outline'} color={liked ? '#F43F5E' : undefined}
    label={liked ? t.unlike : t.like} press={() => like(id)} />;
}

export function Progress({ compact = false }: { compact?: boolean }) {
  const { colors, t, send, ready, lanConnect } = useOtofy();
  const localPos = useSyncExternalStore(positionStore.subscribe, positionStore.get);
  const remote = lanConnect.isControllingRemote ? lanConnect.remoteState : null;
  const position = remote ? Math.round((remote.positionSec || 0) * 1000) : localPos.position;
  const duration = remote ? Math.max(1000, Math.round((remote.durationSec || 0) * 1000)) : localPos.duration;
  const canSeek = remote ? lanConnect.connected : ready;
  const doSeek = (ms: number) => {
    if (remote) lanConnect.sendRemoteCommand({ action: 'seek', positionSec: ms / 1000 });
    else send('seek', ms);
  };
  const [width, setWidth] = useState(1);
  const [drag,preview] = useState<number>();
  const time = drag ?? position;
  const target = (x:number)=>Math.max(0,Math.min(duration,Math.round(duration*x/width)));
  const rail = <View pointerEvents="none" style={{ backgroundColor: colors.rail, height: compact ? (drag !== undefined ? 6 : 4.5) : 5, borderRadius: compact ? 0 : 4 }}>
    <View style={{ width: `${100 * time / Math.max(1,duration)}%`, height: '100%', backgroundColor: colors.ink, borderRadius: compact ? 0 : 4 }}>
      {(!compact || drag !== undefined) && <View style={[styles.thumb, { backgroundColor: colors.ink, top: compact ? -3.5 : -4 }]} />}
    </View>
  </View>;
  if (compact) {
    return (
      <View
        testID="mini-seek"
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={t.seek}
        accessibilityValue={{ min: 0, max: duration, now: time, text: clock(time) }}
        accessibilityState={{ disabled: !canSeek }}
        style={{ paddingBottom: 11, marginBottom: -11, zIndex: 2 }}
        onLayout={e => setWidth(Math.max(1, e.nativeEvent.layout.width))}
        onStartShouldSetResponder={() => canSeek}
        onMoveShouldSetResponder={() => canSeek}
        onResponderGrant={e => preview(target(e.nativeEvent.locationX))}
        onResponderMove={e => preview(target(e.nativeEvent.locationX))}
        onResponderTerminate={() => preview(undefined)}
        onResponderRelease={e => {
          const next = target(e.nativeEvent.locationX);
          preview(undefined);
          doSeek(next);
        }}
      >
        {rail}
      </View>
    );
  }
  return <>
    <View testID="player-seek" accessible style={{ height: 48, justifyContent: 'center' }}
      accessibilityRole="adjustable" accessibilityLabel={t.seek}
      accessibilityValue={{ min: 0, max: duration, now: time, text: clock(time) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      accessibilityState={{disabled:!canSeek}}
      onAccessibilityAction={e => canSeek && doSeek(Math.max(0,Math.min(duration,
        position + (e.nativeEvent.actionName === 'increment' ? 2000 : -2000))))}
      onLayout={e => setWidth(Math.max(1, e.nativeEvent.layout.width))}
      onStartShouldSetResponder={()=>canSeek}
      onResponderGrant={e=>preview(target(e.nativeEvent.locationX))}
      onResponderMove={e=>preview(target(e.nativeEvent.locationX))}
      onResponderTerminate={()=>preview(undefined)}
      onResponderRelease={e=>{preview(undefined);doSeek(target(e.nativeEvent.locationX));}}>{rail}</View>
    <View style={[s.space, { marginTop: -10, marginBottom: 4 }]} pointerEvents="none">
      <Label muted weight="mono" size={12}>{clock(time)}</Label>
      <Label muted weight="mono" size={12}>{clock(duration)}</Label>
    </View>
  </>;
}

export function Issue() {
  const { message, retry, t, colors, prefs } = useOtofy();
  if (!message) return null;
  if (message === t.playbackError) {
    const ru = prefs.language === 'ru';
    const copy = ru ? 'Скопировать лог' : 'Copy log';
    return <View style={[s.row,styles.item,{backgroundColor:colors.raised}]}>
      <Pressable testID="copy-playback-error" accessibilityRole="button" accessibilityLabel={message+'. '+copy}
        style={[s.grow,s.row,{gap:10,minHeight:48}]} onPress={async()=>{
          try {
            await player.copyPlaybackError();
            Alert.alert(ru?'Лог скопирован':'Log copied');
          } catch { Alert.alert(ru?'Не удалось скопировать лог':'Could not copy log'); }
        }}>
        <Icon name="copy-outline"/>
        <View style={s.grow}>
          <Label size={14} accessibilityLiveRegion="polite">{message}</Label>
          <Label size={13} muted>{copy}</Label>
        </View>
      </Pressable>
      <Pressable testID="retry-playback" accessibilityRole="button" onPress={retry} style={[s.center,{minHeight:48,minWidth:48,maxWidth:'40%'}]}>
        <Label weight="bold" size={14}>{t.retry}</Label>
      </Pressable>
    </View>;
  }
  return <Pressable accessibilityRole="button" onPress={retry} style={[s.row, styles.item, { backgroundColor: colors.raised }]}>
    <Icon name="alert-circle-outline" />
    <Label style={s.grow} size={14} accessibilityLiveRegion="polite">{message}</Label>
    <Label weight="bold" size={14}>{t.retry}</Label>
  </Pressable>;
}

export function Mini() {
  const { colors, t, status, ready, toggle, send, songs, lanConnect } = useOtofy();
  const remote = lanConnect.isControllingRemote ? lanConnect.remoteState : null;
  if (!remote && status && !status.id) return <Issue />;
  const playing = remote ? remote.isPlaying : Boolean(status?.playing);
  const title = remote ? (remote.track?.title || lanConnect.desktopDevice?.name || 'Otofy Desktop') : songs[status?.id || '']?.title;
  const artist = remote
    ? `${lanConnect.desktopDevice?.name || 'PC'} · ${remote.track?.artist || ''}`.replace(/ · $/, '')
    : (songs[status?.id || '']?.artist || t.unknown);
  const canControl = remote ? lanConnect.connected : ready;
  const onToggle = () => {
    if (remote) lanConnect.sendRemoteCommand({ action: 'toggle' });
    else toggle();
  };
  const onNext = () => {
    if (remote) lanConnect.sendRemoteCommand({ action: 'next' });
    else send('next');
  };
  return <View>
    <Issue />
    {(remote || status) ? <View style={[styles.mini, {
      backgroundColor: colors.dark ? '#0c0c0e' : '#ffffff',
      borderBottomColor: colors.border,
    }]}>
      <Progress compact />
      <View style={[s.row, { paddingLeft: 12, paddingRight: 10, paddingVertical: 8, gap: 6 }]}>
        <Pressable accessibilityRole="button" testID="mini-open" accessibilityLabel={t.show + ', ' + title}
          onPress={() => router.navigate('/player')} style={[s.grow, s.row, { gap: 11, minHeight: 44 }]}>
          {remote ? (
            remote.track?.artworkUrl ? (
              <Image source={{ uri: remote.track.artworkUrl }} style={{ width: 44, height: 44, borderRadius: 8, backgroundColor: colors.raised }} />
            ) : (
              <View style={[s.center, { width: 44, height: 44, borderRadius: 8, backgroundColor: colors.raised }]}>
                <Icon name="desktop-outline" size={20} color={colors.ink} />
              </View>
            )
          ) : (
            <Art id={status!.id} size={44} />
          )}
          <View style={s.grow}>
            <Label weight="heavy" numberOfLines={1} size={14}>{title}</Label>
            <View style={[s.row, { gap: 4 }]}>
              {remote && <Icon name="desktop-outline" size={11} color="#10b981" />}
              <Label muted numberOfLines={1} size={12} style={remote ? { color: '#10b981' } : undefined}>{artist}</Label>
            </View>
          </View>
        </Pressable>
        {remote ? (
          <Button name="desktop-outline" label="Otofy Connect" color="#10b981" press={() => router.navigate('/connect')} />
        ) : (
          <Like id={status!.id} />
        )}
        {!remote && status?.buffering ? <ActivityIndicator style={{ width: 38, height: 38 }} color={colors.ink} /> :
          <SpringPressable testID="mini-toggle" accessibilityRole="button" accessibilityLabel={playing ? t.pause : t.play}
            disabled={!canControl} onPress={onToggle} scaleTo={0.9}
            style={[s.center, {
              width: 36, height: 36, borderRadius: 8,
              backgroundColor: colors.primary,
              opacity: !canControl ? 0.5 : 1,
            }]}>
            <View style={{ marginLeft: playing ? 0 : 1.5 }}>
              <Icon name={playing ? 'pause' : 'play'} size={17} color={colors.onPrimary} />
            </View>
          </SpringPressable>}
        <SpringPressable testID="mini-next" accessibilityRole="button" accessibilityLabel={t.next}
          disabled={!canControl} onPress={onNext} scaleTo={0.88}
          style={[s.center, { width: 34, height: 36, opacity: !canControl ? 0.4 : 1 }]}>
          <Icon name="play-skip-forward" size={19} color={colors.ink} />
        </SpringPressable>
      </View>
    </View> : <Label muted size={13} style={{ padding: 8 }}>{t.connecting}</Label>}
  </View>;
}

export function TrackRow({ id, play, choose, checked, active, controls }: {
  id: string; play: () => void; choose?: () => void; checked?: boolean; active?: boolean; controls?: React.ReactNode;
}) {
  const { colors, status, setMenu, ready, t, songs } = useOtofy();
  const song = songs[id];
  if (!song) return null;
  const current = active ?? status?.id === id;
  return <View style={[s.row, {
    borderRadius: 14,
    paddingLeft: 8,
    paddingRight: 2,
    backgroundColor: current || checked ? colors.panel : 'transparent',
    borderWidth: current || checked ? 1 : 0,
    borderColor: current || checked ? colors.border : 'transparent',
  }]}>
    <Pressable accessibilityRole="button" testID={'track-' + id} disabled={!ready}
      onPress={checked !== undefined ? choose : !song.uri ? () => setMenu(id) : play} onLongPress={choose}
      style={({ pressed }) => [s.row, s.grow, { minHeight: 62, paddingVertical: 6, gap: 12, opacity: pressed ? 0.6 : 1 }]}>
      {checked !== undefined && <Icon name={checked ? 'checkbox' : 'square-outline'} />}
      <Art id={id} size={46} />
      <View style={s.grow}>
        <Label weight="bold" size={14} numberOfLines={1}>{song.title}</Label>
        <Label muted size={12} numberOfLines={1}>{!song.uri ? t.unavailable + ' · ' : ''}{song.artist || t.unknown}</Label>
      </View>
      {current && status?.playing && <Icon name="volume-high" size={15} color={colors.ink} />}
    </Pressable>
    {controls ?? (checked === undefined && <>
      <Like id={id} />
      <Button name="ellipsis-horizontal" label={t.more + ', ' + song.title} press={() => setMenu(id)} />
    </>)}
  </View>;
}

function Action({ icon, text, press }: { icon: Glyph; text: string; press: () => void }) {
  return <Pressable accessibilityRole="button" style={[s.row, styles.item]} onPress={press}>
    <Icon name={icon} /><Label style={s.grow}>{text}</Label>
  </Pressable>;
}

function Queue() {
  const { queue, status, edit, t, setMenu } = useOtofy();
  const start = status?.index ?? 0;
  return <FlatList data={queue} keyExtractor={row => String(row.key)}
    ListHeaderComponent={<>
      <Action icon="add-circle-outline" text={t.saveQueue}
        press={() => setMenu({ ids: queue.map(row => row.id), create: true })} />
      {start < queue.length - 1 && <Action icon="trash-outline" text={t.clearNext} press={() => edit('clear')} />}
    </>}
    renderItem={({ item, index }) => <TrackRow id={item.id} active={index === start}
      play={() => edit('jump', item.key)} controls={<>
        <Button name="arrow-up" label={t.up} disabled={!index} press={() => edit('up', item.key)} />
        <Button name="arrow-down" label={t.down} disabled={index === queue.length - 1} press={() => edit('down', item.key)} />
        <Button name="close" label={t.remove} disabled={queue.length === 1} press={() => edit('remove', item.key)} />
      </>} />} />;
}

function SheetBody() {
  const { menu, setMenu, songs, edit, like, liked, lists, mutate, t, colors, attach } = useOtofy();
  const [name, setName] = useState(typeof menu === 'object' && menu?.list?.name || '');
  const close = () => setMenu(null);
  if (!menu) return null;
  if (menu === 'queue') return <Queue />;
  if (typeof menu === 'object') {
    const save = (id?: number) => {
      if (mutate(() => menu.list ? db.rename(menu.list.id, name) : db.add(menu.ids, name, id))) close();
    };
    return <ScrollView keyboardShouldPersistTaps="handled">
      <View style={[s.row, { gap: 8, marginVertical: 8 }]}>
        <TextInput testID="playlist-name" placeholder={t.playlistName} placeholderTextColor={colors.muted}
          maxLength={100} value={name} onChangeText={setName} onSubmitEditing={() => name.trim() && save()}
          style={[s.grow, { color: colors.ink, fontSize: 17, minHeight: 52, borderRadius: 14, padding: 12, backgroundColor: colors.raised }]} />
        <Button testID="playlist-save" name="checkmark-circle" size={32} label={t.save} disabled={!name.trim()} press={() => save()} />
      </View>
      {!menu.create && !menu.list && lists.map(list =>
        <Action key={list.id} icon="albums-outline" text={list.name} press={() => save(list.id)} />)}
    </ScrollView>;
  }
  const song = songs[menu];
  const info = [song.artist, song.album, clock(song.duration), song.uri.startsWith('YT:') ? 'YouTube Music' : song.uri.startsWith('SC:') ? 'SoundCloud' : song.uri.startsWith('audius:') ? 'Audius' : song.uri ? t.local : t.unavailable,
    song.added && new Date(song.added).toLocaleDateString()].filter(Boolean).join(' · ');
  const saved = liked.includes(menu);
  return <ScrollView>
    <View style={[s.row, { gap: 12, marginVertical: 12 }]}>
      <Art id={menu} size={58} />
      <Label selectable style={s.grow} muted size={14}>{info}</Label>
    </View>
    {!song.uri ? <Action icon="folder-open-outline" text={t.attach}
      press={() => { close(); void attach(menu); }} /> : <>
    <Action icon="play" text={t.playNow} press={() => { edit('set', 0, [menu]); close(); }} />
    <Action icon="play-skip-forward" text={t.soon} press={() => { edit('soon', 0, [menu]); close(); }} />
    <Action icon="list" text={t.append} press={() => { edit('append', 0, [menu]); close(); }} />
    </>}
    {song.uri && <DownloadTrack id={menu} asRow close={close}/>}
    <Action icon={saved ? 'heart' : 'heart-outline'} text={saved ? t.unlike : t.like} press={() => { like(menu); close(); }} />
    <Action icon="add-circle-outline" text={t.add} press={() => setMenu({ ids: [menu] })} />
    <Action icon="share-social-outline" text={t.share} press={() => {
      close();
      void Share.share({ message: song.title + ' — ' + info });
    }} />
  </ScrollView>;
}

export function ActionSheet() {
  const { colors, t, menu, setMenu, prefs, songs } = useOtofy();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [keyboardY, setKeyboardY] = useState<number>();
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', e => setKeyboardY(e.endCoordinates.screenY));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardY(undefined));
    return () => { show.remove(); hide.remove(); };
  }, []);
  if (!menu) return null;
  const close = () => setMenu(null);
  const title = typeof menu === 'object' ? (menu.list ? t.rename : menu.create ? t.create : t.add)
    : menu === 'queue' ? t.queue : songs[menu]?.title;
  return <Modal transparent statusBarTranslucent animationType={prefs.reducedMotion ? 'none' : 'slide'} onRequestClose={close}>
    <View style={[styles.overlay, { paddingBottom: keyboardY ? Math.max(0, height - keyboardY) : 0 }]}>
      <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={close} />
      <View style={[styles.sheet, { backgroundColor: colors.sheet, borderTopWidth: 1, borderColor: colors.border, paddingBottom: 16 + insets.bottom }]}>
        <View style={[styles.handle, { backgroundColor: colors.rail }]} />
        <View style={s.space}>
          <Label size={22} numberOfLines={2} weight="heavy" style={s.grow}>{title}</Label>
          <Button name="close" label={t.close} press={close} />
        </View>
        <SheetBody key={typeof menu} />
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  mini: { borderRadius: 0, borderBottomWidth: StyleSheet.hairlineWidth, overflow: 'visible' },
  thumb: { position: 'absolute', right: -6, top: -4, width: 13, height: 13, borderRadius: 7 },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.62)' },
  sheet: { paddingHorizontal: 20, paddingTop: 10, borderTopLeftRadius: 26, borderTopRightRadius: 26, maxHeight: '85%' },
  handle: { width: 38, height: 4, alignSelf: 'center', borderRadius: 4, marginBottom: 10 },
  item: { minHeight: 54, padding: 10, gap: 14, borderRadius: 14 },
});
