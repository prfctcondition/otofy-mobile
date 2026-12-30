import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Animated, Easing, Image, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getDocumentAsync } from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { useOtofy, positionStore } from './context';
import { lrc, request } from './online';
import { chooseLyrics, currentLine, lyricLines, type Line, type LyricsResult } from './lyricModel';
import * as library from './library';
import { Art, Button, Icon, Label, s } from './ui';
import { Issue } from './transport';

// Desktop-parity title & artist cleaning (from otofy/src/services/lyricsService.ts)
function cleanArtist(artist: string): string {
  if (!artist) return '';
  return artist
    .trim()
    .replace(/\s*[-–—]?\s*Topic$/i, '')
    .replace(/[-_\s]*VEVO$/i, '')
    .replace(/\s*[-–—]?\s*Official(\s+Channel)?$/i, '')
    .replace(/\s+(feat\.?|ft\.?|featuring)\s+.+$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanTitle(title: string): string {
  if (!title) return '';
  return title
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(
      /\(\s*(official(\s+music)?\s+video|official\s+audio|music\s+video|audio|lyrics?(\s+video)?|visualizer|clip(\s+official)?|4k(\s+upgrade)?|hd|hq|explicit|clean|album\s+version|single\s+version|radio\s+edit|(\d{4}\s+)?remaster(ed)?|prod\.[^)]*)\s*\)/gi,
      ' '
    )
    .replace(/\(\s*(feat\.?|ft\.?|featuring|with|w\/)\s+[^)]*\)/gi, ' ')
    .replace(/\s+(feat\.?|ft\.?|featuring|w\/)\s+[^–—\-|/]+/gi, ' ')
    .replace(/\s*[-–—|/]?\s*(official\s+(music\s+)?video|official\s+audio|lyrics?\s+video|visualizer)\s*$/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractArtistAndTitle(rawTitle: string, rawArtist: string): { title: string; artist: string } {
  let artist = cleanArtist(rawArtist || '');
  let title = cleanTitle(rawTitle || '');
  const invalid = new Set(['song', 'video', 'single', 'ep', 'album', 'unknown', 'unknown artist', 'various artists', 'topic', 'vevo']);
  if (invalid.has(artist.toLowerCase())) artist = '';
  for (const sep of [' - ', ' – ', ' — ']) {
    if (title.includes(sep)) {
      const parts = title.split(sep);
      if (parts.length >= 2) {
        if (!artist) {
          artist = cleanArtist(parts[0]);
          title = cleanTitle(parts.slice(1).join(sep));
          break;
        }
        const p0 = cleanArtist(parts[0]).toLowerCase();
        if (p0 === artist.toLowerCase() || artist.toLowerCase().includes(p0)) {
          title = cleanTitle(parts.slice(1).join(sep));
          break;
        }
      }
    }
  }
  return { title: title || rawTitle, artist };
}

function AnimatedLyricLine({
  active,
  past,
  timed,
  full,
  text,
  activeBg,
  pastColor,
  futureColor,
  ink,
  reducedMotion,
  testID,
  onPress,
}: {
  active: boolean;
  past: boolean;
  timed: boolean;
  full: boolean;
  text: string;
  activeBg: string;
  pastColor: string;
  futureColor: string;
  ink: string;
  reducedMotion: boolean;
  testID: string;
  onPress: () => void;
}) {
  const [anim] = useState(() => new Animated.Value(active ? 1 : 0));
  useEffect(() => {
    if (reducedMotion) {
      anim.setValue(active ? 1 : 0);
      return;
    }
    Animated.timing(anim, {
      toValue: active ? 1 : 0,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [active, reducedMotion, anim]);

  const scale = anim.interpolate({ inputRange: [0, 1], outputRange: [0.985, 1] });
  const opacity = anim.interpolate({ inputRange: [0, 1], outputRange: [past ? 0.72 : 0.55, 1] });

  return (
    <Animated.View style={{ transform: [{ scale }], opacity: timed ? opacity : 1 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        testID={testID}
        style={{
          minHeight: 44,
          paddingVertical: full ? 9 : 6,
          paddingHorizontal: 12,
          borderRadius: 12,
          marginVertical: 2,
          backgroundColor: active ? activeBg : 'transparent',
          borderLeftWidth: 3,
          borderLeftColor: active ? ink : 'transparent',
          justifyContent: 'center',
        }}
        onPress={onPress}
      >
        <Label
          size={full ? 21 : 16}
          weight="heavy"
          style={{
            color: !timed || active ? ink : past ? pastColor : futureColor,
            lineHeight: full ? 29 : 23,
          }}
        >
          {text}
        </Label>
      </Pressable>
    </Animated.View>
  );
}

function Verse({ lines, full }: { lines: Line[]; full: boolean }) {
  const { send, prefs, colors } = useOtofy();
  const current = useSyncExternalStore(positionStore.subscribe, () => currentLine(lines, positionStore.get().position));
  const [manual, setManual] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const offsets = useRef<number[]>([]);
  const [layout, setLayout] = useState(0);
  const [height, setHeight] = useState(0);
  const timed = lines[0]?.at >= 0;

  useEffect(() => {
    if (full && !manual && current >= 0 && height && layout) {
      scroll.current?.scrollTo({
        y: Math.max(0, (offsets.current[current] ?? 0) - height * 0.34),
        animated: !prefs.reducedMotion && current > 0,
      });
    }
  }, [full, current, manual, height, layout, prefs.reducedMotion]);

  const start = full ? 0 : Math.max(0, Math.min(current, lines.length - 4));
  const activeBg = colors.dark ? 'rgba(255,255,255,0.12)' : 'rgba(28,48,97,0.08)';
  const pastColor = colors.dark ? 'rgba(255,255,255,0.62)' : '#4b5b7a';
  const futureColor = colors.dark ? 'rgba(255,255,255,0.38)' : '#8a99b5';

  const content = (full ? lines : lines.slice(start, start + 4)).map(({ at, text }, n) => {
    const i = n + start;
    const active = timed && i === current;
    const past = timed && i < current;
    return (
      <View key={i} onLayout={e => { offsets.current[i] = e.nativeEvent.layout.y; }}>
        {timed ? (
          <AnimatedLyricLine
            active={active}
            past={past}
            timed={timed}
            full={full}
            text={text}
            activeBg={activeBg}
            pastColor={pastColor}
            futureColor={futureColor}
            ink={colors.ink}
            reducedMotion={prefs.reducedMotion}
            testID={'lyric-' + i}
            onPress={() => {
              send('seek', at);
              setManual(false);
            }}
          />
        ) : (
          <View style={{ paddingVertical: 5, paddingHorizontal: 8 }}>
            <Label size={full ? 21 : 16} weight="heavy" style={{ color: colors.ink, lineHeight: full ? 29 : 23 }}>
              {text}
            </Label>
          </View>
        )}
      </View>
    );
  });

  if (!full) return <View>{content}</View>;
  return (
    <View style={s.grow}>
      <ScrollView
        ref={scroll}
        showsVerticalScrollIndicator={false}
        onScrollBeginDrag={() => setManual(true)}
        onContentSizeChange={(_, h) => setLayout(h)}
        onLayout={e => setHeight(e.nativeEvent.layout.height)}
        contentContainerStyle={{ paddingBottom: 96 }}
      >
        {content}
      </ScrollView>
      {manual && timed && current >= 0 && (
        <Pressable
          accessibilityRole="button"
          onPress={() => setManual(false)}
          style={[s.center, { backgroundColor: colors.primary, borderRadius: 24, minHeight: 44, paddingHorizontal: 18, alignSelf: 'center', marginBottom: 8 }]}
        >
          <Label weight="bold" size={13} style={{ color: colors.onPrimary }}>
            {prefs.language === 'ru' ? 'К текущей строке' : 'Current line'}
          </Label>
        </Pressable>
      )}
    </View>
  );
}

type Props = { id: string; expanded: boolean; expand: (show: boolean) => void; children: ReactNode };

export function Lyrics({ id, expanded, expand, children }: Props) {
  const { songs, prefs, t, colors } = useOtofy();
  const song = songs[id];
  const ru = prefs.language === 'ru';
  const [body, replace] = useState(() => library.localLyrics(id));
  const [result, set] = useState<{ key: string; rows: Line[]; candidates: LyricsResult[]; error: boolean }>();
  const [search, showSearch] = useState(false);
  const [showCandidates, setShowCandidates] = useState(false);
  const [term, type] = useState('');
  const [query, lookup] = useState({ text: '', attempt: 0 });
  const online = /^(YT:|SC:)/.test(id);
  const localOnly = !online && !query.attempt && !body;
  const cleaned = useMemo(() => extractArtistAndTitle(song?.title || '', song?.artist || ''), [song?.title, song?.artist]);
  const duration = song?.duration;
  const key = JSON.stringify([cleaned.title, cleaned.artist, duration, query]);
  const matching = result?.key === key ? result : undefined;
  const localRows = useMemo(() => (body ? lyricLines(body, lrc) : []), [body]);
  const rows = body ? localRows : matching?.rows || [];
  const candidates = matching?.candidates || [];
  const busy = !body && !localOnly && !!cleaned.title && !matching;
  const error = !body && matching?.error;
  const heading = ru ? 'Текст песни' : 'Lyrics';

  useEffect(() => {
    if (body || localOnly || !cleaned.title) return;
    const c = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const params = query.text
          ? 'q=' + encodeURIComponent(query.text)
          : 'track_name=' + encodeURIComponent(cleaned.title) + '&artist_name=' + encodeURIComponent(cleaned.artist || '');
        let hits: LyricsResult[] = JSON.parse(await request('https://lrclib.net/api/search?' + params, c.signal));
        // Desktop fallback: if structured search returned nothing, retry with free-text q
        if (!hits.length && !query.text) {
          const fallbackQ = [cleaned.title, cleaned.artist].filter(Boolean).join(' ');
          hits = JSON.parse(await request('https://lrclib.net/api/search?q=' + encodeURIComponent(fallbackQ), c.signal)).catch(() => []);
        }
        const text = chooseLyrics(hits, duration || positionStore.get().duration);
        if (!c.signal.aborted) set({ key, rows: lyricLines(text, lrc), candidates: hits.slice(0, 12), error: false });
      } catch {
        if (!c.signal.aborted) set({ key, rows: [], candidates: [], error: true });
      }
    }, 260);
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [key, body, localOnly, cleaned.title, cleaned.artist, duration, query]);

  async function pick() {
    const target = library.db;
    try {
      const res = await getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
      if (res.canceled) return;
      const asset = res.assets[0];
      const file = new File(asset.uri);
      try {
        if (!/\.(lrc|txt)$/i.test(asset.name) || file.size > 262144) throw Error();
        const text = await file.text();
        if (!lyricLines(text, lrc).length || target !== library.db) throw Error();
        library.replaceLyrics(id, text);
        replace(text);
        showSearch(false);
        setShowCandidates(false);
      } finally {
        if (file.uri.startsWith(Paths.cache.uri.replace(/\/$/, '') + '/') && file.exists) file.delete();
      }
    } catch {
      Alert.alert(heading, ru ? 'Выберите текстовый файл UTF-8 в формате LRC или TXT до 256 КБ.' : 'Choose a UTF-8 LRC or TXT file up to 256 KB.');
    }
  }

  function submit() {
    const text = term.trim();
    if (!text) return;
    setShowCandidates(true);
    lookup({ text, attempt: query.attempt + 1 });
  }

  function pickCandidate(cand: LyricsResult) {
    const raw = cand.syncedLyrics || cand.plainLyrics || '';
    if (!raw) return;
    library.replaceLyrics(id, raw);
    replace(raw);
    setShowCandidates(false);
    showSearch(false);
  }

  const empty = busy ? (
    <ActivityIndicator style={{ marginVertical: 16 }} color={colors.ink} />
  ) : (
    <Pressable
      accessibilityRole="button"
      style={[s.row, { minHeight: 52, gap: 12 }]}
      onPress={() => (error ? lookup({ ...query, attempt: query.attempt + 1 }) : expand(true))}
    >
      <Label muted style={s.grow} size={14}>
        {error
          ? t.retry
          : localOnly
            ? ru
              ? 'Найти текст или выбрать файл'
              : 'Find lyrics or select file'
            : ru
              ? 'Текст не найден. Попробовать другой запрос'
              : 'No lyrics found. Try another search'}
      </Label>
      <Icon name={error ? 'refresh' : 'search'} size={19} color={colors.muted} />
    </Pressable>
  );
  const source = body ? t.local : 'Powered by LRCLIB';

  return (
    <>
      <View style={{ marginTop: 12, borderRadius: 20, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' }}>
        <View style={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: 14 }}>
          <Pressable accessibilityRole="button" testID="lyrics-expand" onPress={() => expand(true)} style={[s.space, { minHeight: 48, gap: 10 }]}>
            <Label weight="heavy" size={17} style={s.grow}>{heading}</Label>
            <View style={[s.center, { height: 32, width: 32, borderRadius: 16, backgroundColor: colors.chip, borderWidth: 1, borderColor: colors.border }]}>
              <Icon name="expand" size={16} />
            </View>
          </Pressable>
          {rows.length && !busy ? <Verse lines={rows} full={false} /> : empty}
          <Label muted size={11} weight="bold" style={{ marginTop: 10 }}>{source}</Label>
        </View>
      </View>

      <Modal visible={expanded} animationType={prefs.reducedMotion ? 'none' : 'slide'} onRequestClose={() => expand(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
          {!!song?.cover && (
            <Image source={{ uri: song.cover }} blurRadius={60} style={[StyleSheet.absoluteFill, { opacity: colors.dark ? 0.22 : 0.12 }]} />
          )}
          <View style={[s.content, { flex: 1, paddingHorizontal: 18, paddingBottom: 12 }]}>
            <View style={[s.row, { gap: 10, minHeight: 62, marginLeft: -10 }]}>
              <Button testID="lyrics-close" name="chevron-down" label={t.back} press={() => expand(false)} />
              <Art id={id} size={40} />
              <View style={s.grow}>
                <Label weight="heavy" size={15} numberOfLines={1}>{cleaned.title || song?.title}</Label>
                <Label muted size={12} numberOfLines={1}>{cleaned.artist || song?.artist || t.unknown}</Label>
              </View>
              <Button name="document-attach-outline" label={ru ? 'Выбрать LRC или TXT' : 'Choose LRC or TXT'} press={pick} />
            </View>

            <View style={[s.space, { marginBottom: 6 }]}>
              <Label muted weight="bold" size={12} style={s.grow}>{source}</Label>
              {body ? (
                <Button
                  name="trash-outline"
                  label={t.remove}
                  press={() =>
                    Alert.alert(t.remove, heading, [
                      { text: t.cancel },
                      {
                        text: t.remove,
                        onPress: () => {
                          library.replaceLyrics(id);
                          replace(undefined);
                        },
                      },
                    ])
                  }
                />
              ) : (
                <Button
                  name="search"
                  label={t.search}
                  press={() => {
                    type([cleaned.title, cleaned.artist].filter(Boolean).join(' '));
                    showSearch(v => !v);
                  }}
                />
              )}
            </View>

            {search && !body && (
              <View style={[s.row, { paddingLeft: 14, borderRadius: 14, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.border, marginBottom: 8 }]}>
                <TextInput
                  value={term}
                  onChangeText={type}
                  onSubmitEditing={submit}
                  returnKeyType="search"
                  autoFocus
                  accessibilityLabel={t.search}
                  maxLength={256}
                  style={{ color: colors.ink, minHeight: 46, flex: 1, fontSize: 14 }}
                />
                <Button name="arrow-forward" label={t.search} press={submit} />
              </View>
            )}

            <Issue />

            {showCandidates && candidates.length > 0 && !busy ? (
              <ScrollView style={s.grow} contentContainerStyle={{ gap: 8, paddingBottom: 20 }}>
                <View style={s.space}>
                  <Label weight="heavy" size={14}>{ru ? 'Выберите вариант текста' : 'Choose lyrics match'}</Label>
                  <Button name="close" label={t.close} press={() => setShowCandidates(false)} />
                </View>
                {candidates.map((cand, idx) => (
                  <Pressable
                    key={idx}
                    onPress={() => pickCandidate(cand)}
                    style={({ pressed }) => ({
                      padding: 12,
                      borderRadius: 14,
                      backgroundColor: colors.panel,
                      borderWidth: 1,
                      borderColor: colors.border,
                      gap: 3,
                      opacity: pressed ? 0.7 : 1,
                    })}
                  >
                    <View style={s.space}>
                      <Label weight="bold" size={14} numberOfLines={1} style={s.grow}>{cand.trackName || cleaned.title}</Label>
                      <Label size={11} weight="heavy" style={{ color: cand.syncedLyrics ? colors.ink : colors.muted }}>
                        {cand.syncedLyrics ? 'SYNCED' : 'PLAIN'}
                      </Label>
                    </View>
                    <Label muted size={12} numberOfLines={1}>{cand.artistName || cleaned.artist}</Label>
                  </Pressable>
                ))}
              </ScrollView>
            ) : rows.length && !busy ? (
              <Verse lines={rows} full />
            ) : (
              <View style={[s.grow, s.center, { gap: 10 }]}>
                {busy ? (
                  <ActivityIndicator color={colors.ink} />
                ) : (
                  <>
                    <Label weight="heavy" size={19}>{error ? t.failure : localOnly ? heading : t.noResults}</Label>
                    <Pressable
                      accessibilityRole="button"
                      style={[s.row, { minHeight: 44, gap: 8 }]}
                      onPress={() => lookup({ ...query, attempt: query.attempt + 1 })}
                    >
                      <Icon name="search" size={18} />
                      <Label>{error ? t.retry : ru ? 'Поиск в LRCLIB' : 'Search LRCLIB'}</Label>
                    </Pressable>
                    <Pressable accessibilityRole="button" style={[s.row, { minHeight: 44, gap: 8 }]} onPress={pick}>
                      <Icon name="document-text-outline" size={18} />
                      <Label>{ru ? 'Выбрать LRC или TXT' : 'Choose LRC or TXT'}</Label>
                    </Pressable>
                  </>
                )}
              </View>
            )}
            {children}
          </View>
        </SafeAreaView>
      </Modal>
    </>
  );
}
