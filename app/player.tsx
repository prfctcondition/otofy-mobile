import { Reveal } from '../src/Motion';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, Share, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getTrackRadio } from '../src/catalogs';
import { useOtofy } from '../src/context';
import { Lyrics } from '../src/Lyrics';
import { DownloadStatus } from '../src/OnlinePanel';
import { DownloadTrack, Issue, Like, Progress } from '../src/transport';
import { Art, Button, Icon, Label, SpringPressable, s } from '../src/ui';

function PlayerArt({ id, cover, size }: { id: string; cover?: string; size: number }) {
  const { prefs, colors } = useOtofy();
  const [unavailable, fail] = useState(false);
  const large =
    cover && /^https:\/\/(?:lh[0-9]+|yt[0-9]+)\.googleusercontent\.com\//i.test(cover)
      ? cover.replace(/=w\d+-h\d+(?=-|$)/, '=w720-h720')
      : cover;
  return (
    <View
      style={[
        styles.art,
        {
          width: size,
          height: size,
          overflow: 'hidden',
          borderWidth: 1,
          borderColor: colors.border,
        },
      ]}
    >
      <Art id={id} size={size} />
      {large && large !== cover && !unavailable && (
        <Image
          source={{ uri: large }}
          style={StyleSheet.absoluteFill}
          onError={() => fail(true)}
          fadeDuration={prefs.reducedMotion ? 0 : 160}
        />
      )}
    </View>
  );
}

function Controls({ small = false }: { small?: boolean }) {
  const { status, t, colors, toggle, send, ready, edit, queue, lanConnect } = useOtofy();
  const remote = lanConnect.isControllingRemote ? lanConnect.remoteState : null;
  if (!remote && !status) return null;
  const size = small ? 52 : 66;
  const active = colors.ink;
  const isPlaying = remote ? remote.isPlaying : Boolean(status?.playing);
  const isBuffering = remote ? false : Boolean(status?.buffering);
  const isShuffle = remote ? remote.isShuffle : Boolean(status?.shuffle);
  const repeatNum = remote
    ? (remote.repeatMode === 'one' ? 1 : remote.repeatMode === 'all' ? 2 : 0)
    : (status?.repeat ?? 0);
  const canControl = remote ? lanConnect.connected : ready;
  return (
    <View style={[s.space, { marginVertical: small ? 4 : 8 }]}>
      <SpringPressable
        style={s.icon}
        scaleTo={0.86}
        accessibilityRole="button"
        accessibilityLabel={t.shuffle}
        accessibilityState={{ selected: isShuffle }}
        onPress={() =>
          remote
            ? lanConnect.sendRemoteCommand({ action: 'shuffle', enabled: !isShuffle })
            : edit('shuffle')
        }
      >
        <Icon name="shuffle" size={23} color={isShuffle ? active : colors.dim} />
        {isShuffle && <View style={[styles.dot, { backgroundColor: active }]} />}
      </SpringPressable>

      <Button
        name="play-skip-back"
        size={29}
        label={t.previous}
        press={() => (remote ? lanConnect.sendRemoteCommand({ action: 'prev' }) : send('previous'))}
        disabled={!canControl}
      />

      <SpringPressable
        testID="player-toggle"
        accessibilityLabel={isPlaying ? t.pause : t.play}
        accessibilityRole="button"
        accessibilityState={{ disabled: !canControl, busy: isBuffering }}
        disabled={!canControl}
        onPress={() => (remote ? lanConnect.sendRemoteCommand({ action: 'toggle' }) : toggle())}
        scaleTo={0.91}
        style={[
          s.center,
          {
            backgroundColor: colors.primary,
            height: size,
            width: size,
            borderRadius: size / 2,
            opacity: !canControl ? 0.5 : 1,
            boxShadow: colors.dark ? undefined : '0px 10px 24px rgba(28,48,97,0.25)',
          },
        ]}
      >
        {isBuffering ? (
          <ActivityIndicator color={colors.onPrimary} />
        ) : (
          <View style={{ marginLeft: isPlaying ? 0 : 3 }}>
            <Icon name={isPlaying ? 'pause' : 'play'} size={small ? 26 : 32} color={colors.onPrimary} />
          </View>
        )}
      </SpringPressable>

      <Button
        name="play-skip-forward"
        size={29}
        label={t.next}
        press={() => (remote ? lanConnect.sendRemoteCommand({ action: 'next' }) : send('next'))}
        disabled={!canControl || (!remote && (status!.index >= queue.length - 1 && status!.repeat !== 2))}
      />

      <SpringPressable
        style={s.icon}
        scaleTo={0.86}
        accessibilityRole="button"
        accessibilityLabel={t.repeat[repeatNum]}
        accessibilityState={{ selected: !!repeatNum }}
        onPress={() => {
          if (remote) {
            const nextMode = remote.repeatMode === 'off' ? 'all' : remote.repeatMode === 'all' ? 'one' : 'off';
            lanConnect.sendRemoteCommand({ action: 'repeat', mode: nextMode });
          } else {
            edit('repeat');
          }
        }}
      >
        <Icon name="repeat" size={24} color={repeatNum ? active : colors.dim} />
        {repeatNum === 1 && (
          <Label size={10} weight="heavy" style={{ position: 'absolute', right: 4, top: 2, color: active }}>
            1
          </Label>
        )}
        {!!repeatNum && <View style={[styles.dot, { backgroundColor: active }]} />}
      </SpringPressable>
    </View>
  );
}

function Actions({ id }: { id: string }) {
  const { t, prefs, colors, setMenu, songs, remember, edit } = useOtofy();
  const [busy, setBusy] = useState(false);
  const [addedCount, setAddedCount] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const ru = prefs.language === 'ru';
  const song = songs[id];
  const url = /^YT:[\w-]{11}$/.test(id) ? 'https://music.youtube.com/watch?v=' + id.slice(3) : '';

  const startRadio = async () => {
    if (busy) {
      abortRef.current?.abort();
      setBusy(false);
      return;
    }
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setBusy(true);
    setAddedCount(null);
    try {
      const radioTracks = await getTrackRadio(id, song?.title || '', song?.artist || '', ctrl.signal);
      if (ctrl.signal.aborted) return;
      if (!radioTracks.length) {
        Alert.alert(ru ? 'Радио трека' : 'Track radio', t.noResults);
        return;
      }
      // Desktop parity: keep current track playing seamlessly, replace upcoming queue with native radio tracks
      const { ids, catalog } = remember(radioTracks);
      if (ids.length) {
        edit('clear');
        edit('append', 0, ids, catalog);
        setAddedCount(ids.length);
        setTimeout(() => setAddedCount(null), 3500);
      }
    } catch {
      if (!ctrl.signal.aborted) Alert.alert(ru ? 'Радио трека' : 'Track radio', t.failure);
    } finally {
      if (abortRef.current === ctrl) setBusy(false);
    }
  };

  const title = busy
    ? ru ? 'Подбираем радио…' : 'Tuning radio…'
    : addedCount !== null
      ? ru ? `Радио · +${addedCount}` : `Radio · +${addedCount}`
      : ru ? 'Радио трека' : 'Track radio';

  return (
    <View
      style={[
        s.row,
        {
          marginTop: 10,
          paddingHorizontal: 10,
          paddingVertical: 4,
          borderRadius: 16,
          backgroundColor: colors.panel,
          borderWidth: 1,
          borderColor: colors.border,
        },
      ]}
    >
      <SpringPressable
        testID="track-radio"
        accessibilityRole="button"
        accessibilityLabel={title}
        onPress={() => void startRadio()}
        scaleTo={0.95}
        style={[s.row, s.grow, { minHeight: 44, gap: 8, paddingLeft: 4 }]}
      >
        {busy ? (
          <ActivityIndicator size="small" color={colors.ink} />
        ) : (
          <Icon name={addedCount !== null ? 'checkmark-circle' : 'radio-outline'} size={20} color={colors.ink} />
        )}
        <Label weight="bold" size={13} numberOfLines={1} style={{ flexShrink: 1 }}>
          {title}
        </Label>
      </SpringPressable>
      <DownloadTrack id={id} />
      <Button
        name="share-social-outline"
        label={t.share}
        size={20}
        color={colors.muted}
        disabled={!song}
        press={() =>
          void Share.share({
            message: [song.title, song.artist].filter(Boolean).join(' — ') + (url ? '\n' + url : ''),
          }).catch(() => {})
        }
      />
      <Button
        name="desktop-outline"
        label="Otofy Connect"
        size={20}
        color={colors.muted}
        press={() => router.navigate('/connect')}
      />
      <Button name="list" label={t.queue} testID="player-queue" size={23} press={() => setMenu('queue')} />
    </View>
  );
}

function UpNext() {
  const { status, queue, songs, t, prefs, colors, setMenu, edit } = useOtofy();
  if (!status) return null;
  const next = queue[status.index + 1] ?? (status.repeat === 2 ? queue[0] : undefined);
  return (
    <View style={[styles.card, { backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.border }]}>
      <Pressable accessibilityRole="button" onPress={() => setMenu('queue')} style={[s.space, { minHeight: 50 }]}>
        <Label weight="heavy" size={16} style={s.grow}>
          {next ? (prefs.language === 'ru' ? 'Далее в очереди' : 'Up next') : t.queue}
        </Label>
        <Label size={12} weight="mono" muted>
          {status.index + 1} / {queue.length}
        </Label>
        <Icon name="chevron-forward" size={17} color={colors.dim} />
      </Pressable>
      {next && (
        <Pressable
          accessibilityRole="button"
          onPress={() => edit('jump', next.key)}
          style={({ pressed }) => [s.row, { gap: 12, paddingBottom: 14, opacity: pressed ? 0.65 : 1 }]}
        >
          <Art id={next.id} size={44} />
          <View style={s.grow}>
            <Label weight="bold" size={14} numberOfLines={1}>
              {songs[next.id]?.title || next.id}
            </Label>
            <Label muted size={12} numberOfLines={1}>
              {songs[next.id]?.artist || t.unknown}
            </Label>
          </View>
          <Icon name="play" size={18} color={colors.muted} />
        </Pressable>
      )}
    </View>
  );
}

export default function Player() {
  const { status, t, colors, setMenu, songs, prefs, lanConnect } = useOtofy();
  const ru = prefs.language === 'ru';
  const { width, height, fontScale } = useWindowDimensions();
  const [expanded, expand] = useState(false);
  const pad = width < 360 ? 18 : 22;
  const size = Math.round(Math.min(width - 2 * pad, height * (fontScale > 1.25 ? 0.34 : 0.40), 380));
  const remote = lanConnect.isControllingRemote ? lanConnect.remoteState : null;
  const song = status && songs[status.id];
  const source = remote
    ? (lanConnect.desktopDevice?.name || 'Otofy Desktop')
    : song?.audioId
      ? t.local
      : status?.id.startsWith('YT:')
        ? 'YouTube Music'
        : status?.id.startsWith('SC:')
          ? 'SoundCloud'
          : song?.album || t.local;
  const dark = colors.dark;

  return (
    <View style={[s.grow, { backgroundColor: colors.bg }]}>
      <SafeAreaView style={s.grow}>
        <View style={[s.space, { paddingHorizontal: pad - 10, minHeight: 54 }]}>
          <Button
            testID="player-close"
            name="chevron-down"
            label={t.back}
            size={26}
            press={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          />
          <Pressable
            onPress={() => router.navigate('/connect')}
            style={[
              s.center,
              s.row,
              {
                gap: 6,
                paddingHorizontal: 12,
                paddingVertical: 5,
                borderRadius: 999,
                backgroundColor: colors.panel,
                borderWidth: 1,
                borderColor: remote ? '#10b981' : colors.border,
              },
            ]}
          >
            {remote && <Icon name="desktop-outline" size={13} color="#10b981" />}
            <Label size={11} weight="heavy" numberOfLines={1} style={{ letterSpacing: 0.6, color: remote ? '#10b981' : colors.ink }}>
              {source.toUpperCase()}
            </Label>
          </Pressable>
          <Button name="ellipsis-horizontal" label={t.more} press={() => status && setMenu(status.id)} />
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[s.content, { paddingHorizontal: pad, maxWidth: 456 }]}>
          <Issue />
          {remote ? (
            <>
              <View
                style={[
                  styles.art,
                  {
                    width: size,
                    height: size,
                    overflow: 'hidden',
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.panel,
                    marginTop: height < 720 ? 10 : 18,
                    marginBottom: height < 720 ? 18 : 26,
                  },
                ]}
              >
                {remote.track?.artworkUrl ? (
                  <Image source={{ uri: remote.track.artworkUrl }} style={{ width: size, height: size }} />
                ) : (
                  <View style={[s.center, s.grow]}>
                    <Icon name="desktop-outline" size={56} color={colors.dim} />
                  </View>
                )}
              </View>

              <View style={[s.row, { gap: 8, marginBottom: 6 }]}>
                <View style={s.grow}>
                  <Label weight="heavy" size={width < 360 ? 21 : 24} numberOfLines={2}>
                    {remote.track?.title || (ru ? 'Ничего не играет' : 'Nothing playing')}
                  </Label>
                  <Label muted size={15} numberOfLines={1} style={{ marginTop: 3 }}>
                    {remote.track?.artist || (lanConnect.desktopDevice?.name || 'Otofy Desktop')}
                  </Label>
                </View>
              </View>

              <Progress />
              <Controls />

              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: colors.panel,
                    borderWidth: 1,
                    borderColor: colors.border,
                    paddingVertical: 14,
                    gap: 12,
                  },
                ]}
              >
                <View style={s.space}>
                  <View style={[s.row, { gap: 8 }]}>
                    <Icon name="desktop-outline" size={18} color="#10b981" />
                    <Label weight="heavy" size={14}>
                      {ru ? 'Играет на ' : 'Playing on '}
                      {lanConnect.desktopDevice?.name || 'PC'}
                    </Label>
                  </View>
                  <Pressable
                    onPress={() => lanConnect.transferPlayback(lanConnect.selfDeviceId)}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 6,
                      borderRadius: 999,
                      backgroundColor: colors.primary,
                    }}
                  >
                    <Label size={12} weight="bold" style={{ color: colors.onPrimary }}>
                      {ru ? 'На телефон' : 'To phone'}
                    </Label>
                  </Pressable>
                </View>
                <View style={[s.row, { gap: 8 }]}>
                  <Button
                    name="volume-low-outline"
                    label="-10%"
                    press={() =>
                      lanConnect.sendRemoteCommand({
                        action: 'volume',
                        volume: Math.max(0, (remote.volume ?? 0.8) - 0.1),
                      })
                    }
                  />
                  <View style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.rail, overflow: 'hidden' }}>
                    <View
                      style={{
                        width: `${Math.round((remote.volume ?? 0.8) * 100)}%`,
                        height: '100%',
                        backgroundColor: colors.ink,
                      }}
                    />
                  </View>
                  <Button
                    name="volume-high-outline"
                    label="+10%"
                    press={() =>
                      lanConnect.sendRemoteCommand({
                        action: 'volume',
                        volume: Math.min(1, (remote.volume ?? 0.8) + 0.1),
                      })
                    }
                  />
                </View>
              </View>
            </>
          ) : status && (
            <>
              <Reveal key={'art' + status.id} offset={10} duration={300}>
                <View
                  style={[
                    styles.art,
                    {
                      marginTop: height < 720 ? 10 : 18,
                      marginBottom: height < 720 ? 18 : 26,
                      boxShadow: dark ? undefined : '0px 16px 36px rgba(28,48,97,0.18)',
                    },
                  ]}
                >
                  <PlayerArt key={status.id} id={status.id} cover={song?.cover} size={size} />
                </View>
              </Reveal>

              <View style={[s.row, { gap: 8, marginBottom: 6 }]}>
                <View style={s.grow}>
                  <Label weight="heavy" size={width < 360 ? 21 : 24} numberOfLines={2}>
                    {song?.title || status.id}
                  </Label>
                  <Label muted size={15} numberOfLines={1} style={{ marginTop: 3 }}>
                    {song?.artist || t.unknown}
                  </Label>
                </View>
                <Like id={status.id} />
              </View>

              <Progress />
              <Controls />
              <Actions key={status.id} id={status.id} />
              <DownloadStatus />
              <Lyrics key={'lyrics' + status.id} id={status.id} expanded={expanded} expand={expand}>
                <Progress />
                <Controls small />
              </Lyrics>
              <UpNext />
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  art: { alignSelf: 'center', borderRadius: 22 },
  dot: { width: 4, height: 4, borderRadius: 2, position: 'absolute', bottom: 4 },
  card: { borderRadius: 20, paddingHorizontal: 16, marginTop: 12 },
});
