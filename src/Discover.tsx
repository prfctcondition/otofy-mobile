import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { ArtistPickerModal, CURATED_AVATAR_MAP } from './ArtistPickerModal';
import { genres } from './catalogData';
import { searchSource } from './catalogs';
import { useOtofy } from './context';
import { GenrePickerModal } from './GenrePickerModal';
import { type WeeklyMixCache } from './library';
import { durationLabel, rotate } from './mosaic';
import { type Hit, rank } from './online';
import { useWave } from './OnlinePanel';
import { Art, Button, GlassCard, Icon, Label, Mosaic, Pill, Primary, SecondaryButton, SquareButton, s, type Glyph } from './ui';
import { WaveGeneratingModal } from './WaveGeneratingModal';
import { buildWeeklyGenreMix, isWeeklyMixExpired } from './weeklyMixes';

const mixes = {
  weekly: ['Discover Weekly', 'New music picked for you', 'Новая музыка для вас'],
  daily: ['Daily Mix 01', 'Indie, electronic and more', 'Инди, электроника и др.'],
  hyperpop: ['Hyperpop', 'Maximal beats, digital emotions and pop in overdrive.', 'Мощные биты, цифровые эмоции и поп на пределе.'],
  sugar: ['Sugar Rush', 'Hyperpop anthems and cuts', 'Гимны и находки гиперпопа'],
  glitch: ['Glitch Pop', 'Digitally warped pop & rap', 'Поп и рэп с глитч-эффектами'],
  night: ['Night Drive', 'After dark, on the road', 'Ночная музыка в дорогу'],
};
type Mix = keyof typeof mixes;
type Open = (key: string) => void;
export function isMix(key: string): key is Mix {
  return Object.hasOwn(mixes, key);
}
const contentWidth = (width: number) => Math.min(width, 620) - 32;

// Global mainstream-oriented featured genres on Home (instead of niche Hardstyle/Hardtekk/Hyperpop)
const FEATURED_GENRE_IDS = ['cloud-rap', 'house', 'shoegaze', 'lofi'] as const;

const GENRE_ICONS: Record<string, Glyph> = {
  hyperpop: 'flash-outline',
  hardstyle: 'pulse-outline',
  hardtekk: 'radio-outline',
  breakcore: 'git-branch-outline',
  dubstep: 'stats-chart-outline',
  'drum-and-bass': 'speedometer-outline',
  'drift-phonk': 'flame-outline',
  shoegaze: 'cloudy-night-outline',
  'cloud-rap': 'cloud-outline',
  'uk-garage': 'disc-outline',
  synthwave: 'planet-outline',
  metalcore: 'flash-outline',
  lofi: 'headset-outline',
  'future-bass': 'sparkles-outline',
  techno: 'hardware-chip-outline',
  'post-punk': 'moon-outline',
  house: 'disc-outline',
};

function Hero({ open }: { open: Open }) {
  const { t, colors, prefs, setPrefs, ready, status, queue, toggle } = useOtofy();
  const { busy, showModal, step, progress, start, artists } = useWave();
  const [tuning, tune] = useState(false);
  const ru = prefs.language === 'ru';
  const badge = ru ? 'ПЕРСОНАЛЬНЫЙ ПОТОК' : 'PERSONAL STREAM';
  const avatarMap = prefs.waveArtistAvatars ?? {};
  const hasArtists = artists.length > 0;
  const waveIds = new Set(prefs.waveCache?.tracks?.map(tr => tr.id) ?? []);
  const isWaveActive = Boolean(
    status?.id &&
      waveIds.size > 0 &&
      waveIds.has(status.id) &&
      queue.length >= Math.min(2, waveIds.size) &&
      queue.every(q => waveIds.has(q.id))
  );
  const isWavePlaying = Boolean(isWaveActive && status?.playing);
  const subtitle = hasArtists
    ? (ru ? 'На основе: ' : 'Based on: ') + artists.slice(0, 3).join(', ')
    : ru
      ? 'Выберите любимых артистов, чтобы запустить поток'
      : 'Pick favorite artists to calibrate your endless flow';

  // Desktop-like living pulse animation on My Wave icon when generating or playing
  const [pulse] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (prefs.reducedMotion || (!busy && !status?.playing)) {
      pulse.setValue(1);
      return;
    }
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: busy ? 1.09 : 1.045,
          duration: busy ? 550 : 1200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: busy ? 550 : 1200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [busy, status?.playing, prefs.reducedMotion, pulse]);

  const handlePlay = () => {
    if (!hasArtists) {
      tune(true);
      return;
    }
    if (isWaveActive) {
      toggle();
      return;
    }
    void start(false);
  };

  return (
    <View
      style={{
        backgroundColor: colors.dark ? '#0e0e0e' : 'rgba(255,255,255,0.96)',
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: 24,
        padding: 16,
        marginBottom: 12,
        gap: 14,
        boxShadow: colors.dark ? undefined : '0px 8px 28px rgba(28,48,97,0.06)',
      }}
    >
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          if (!hasArtists) {
            tune(true);
            return;
          }
          open('wave:view');
        }}
        style={({ pressed }) => [s.row, { gap: 13, alignItems: 'center', opacity: pressed ? 0.72 : 1 }]}
      >
        <Animated.View
          style={[
            s.center,
            {
              width: 54,
              height: 54,
              borderRadius: 17,
              backgroundColor: colors.primary,
              transform: [{ scale: pulse }],
              boxShadow: colors.dark ? undefined : '0px 8px 20px rgba(28,48,97,0.22)',
            },
          ]}
        >
          {busy ? (
            <ActivityIndicator color={colors.onPrimary} />
          ) : (
            <Icon name="pulse" size={26} color={colors.onPrimary} />
          )}
        </Animated.View>
        <View style={[s.grow, { gap: 2 }]}>
          <View style={[s.row, { gap: 8 }]}>
            <View
              style={{
                paddingHorizontal: 8,
                paddingVertical: 2,
                borderRadius: 999,
                backgroundColor: colors.dark ? 'rgba(255,255,255,0.08)' : 'rgba(28,48,97,0.07)',
                borderWidth: 1,
                borderColor: colors.border,
              }}
            >
              <Label size={9} weight="heavy" style={{ letterSpacing: 0.9 }}>
                {badge}
              </Label>
            </View>
          </View>
          <Label weight="heavy" size={24} numberOfLines={1} adjustsFontSizeToFit>
            {t.wave}
          </Label>
          <Label muted size={12} numberOfLines={1}>
            {subtitle}
          </Label>
        </View>
      </Pressable>

      {hasArtists && (
        <ScrollView
          horizontal
          nestedScrollEnabled
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 7, paddingRight: 6 }}
        >
          {artists.map(name => {
            const photo = avatarMap[name] || CURATED_AVATAR_MAP[name.toLowerCase()];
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
                    backgroundColor: colors.chip,
                    borderWidth: 1,
                    borderColor: colors.border,
                  },
                ]}
              >
                {photo && (
                  <Image
                    source={{ uri: photo }}
                    style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primary }}
                  />
                )}
                <Label size={12} weight="bold" numberOfLines={1}>
                  {name}
                </Label>
              </View>
            );
          })}
        </ScrollView>
      )}

      {/* Senior UX/UI single-row action bar: compact square Tune & Remix on left, full-contrast Listen CTA on right */}
      <View style={[s.row, { gap: 8, alignItems: 'center' }]}>
        <SquareButton
          name="options-outline"
          label={ru ? 'Настроить' : 'Tune'}
          press={() => tune(true)}
        />
        {hasArtists && (
          <SquareButton
            name="shuffle"
            label={ru ? 'Ремикс' : 'Remix'}
            press={() => void start(true)}
            disabled={!ready || busy}
          />
        )}
        <View style={s.grow}>
          <Pressable
            testID="wave-play"
            accessibilityRole="button"
            disabled={!ready}
            onPress={handlePlay}
            style={({ pressed }) => [
              s.center,
              s.row,
              {
                height: 44,
                borderRadius: 14,
                backgroundColor: colors.primary,
                gap: 8,
                opacity: !ready || pressed ? 0.6 : 1,
                boxShadow: colors.dark ? undefined : '0px 6px 18px rgba(28,48,97,0.20)',
              },
            ]}
          >
            <Icon
              name={busy ? 'close' : isWavePlaying ? 'pause' : hasArtists ? 'play' : 'sparkles'}
              color={colors.onPrimary}
              size={16}
            />
            <Label weight="heavy" size={14} style={{ color: colors.onPrimary }}>
              {busy ? t.cancel : isWavePlaying ? t.pause : hasArtists ? t.listen : ru ? 'Выбрать артистов' : 'Choose Artists'}
            </Label>
          </Pressable>
        </View>
      </View>

      <ArtistPickerModal
        visible={tuning}
        initial={prefs.waveArtists ?? []}
        initialAvatars={prefs.waveArtistAvatars}
        onSave={(waveArtists, waveArtistAvatars) => {
          setPrefs(p => ({ ...p, waveArtists, waveArtistAvatars }));
          if (waveArtists.length > 0) {
            void start(true, waveArtists, true);
          }
        }}
        onClose={() => tune(false)}
      />
      <WaveGeneratingModal
        visible={showModal}
        step={step}
        progress={progress}
        artists={artists}
        avatars={avatarMap}
        onCancel={() => void start(false)}
      />
    </View>
  );
}

function WeeklyPicksSection({ open }: { open: Open }) {
  const { prefs, setPrefs, colors } = useOtofy();
  const ru = prefs.language === 'ru';
  const lang = ru ? 'ru' : 'en';
  const [pickerOpen, setPickerOpen] = useState(false);
  const favGenres = prefs.favoriteGenres?.length ? prefs.favoriteGenres : ['cloud-rap', 'house', 'lofi'];
  const stored = prefs.weeklyMixes ?? {};
  const [loadingIds, setLoadingIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const ctrl = new AbortController();
    const toFetch = favGenres.filter(id => isWeeklyMixExpired(stored[id]));
    if (!toFetch.length) return () => ctrl.abort();

    void (async () => {
      await Promise.resolve();
      if (ctrl.signal.aborted) return;
      setLoadingIds(prev => {
        const next = { ...prev };
        for (const id of toFetch) next[id] = true;
        return next;
      });
      for (const id of toFetch.slice(0, 6)) {
        if (ctrl.signal.aborted) return;
        const mix = await buildWeeklyGenreMix(id, lang, ctrl.signal).catch(() => null);
        if (ctrl.signal.aborted) return;
        setLoadingIds(prev => ({ ...prev, [id]: false }));
        if (mix) {
          setPrefs(p => ({
            ...p,
            weeklyMixes: { ...(p.weeklyMixes ?? {}), [id]: mix },
          }));
        }
      }
    })();

    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [favGenres.join(','), lang]);

  return (
    <View style={{ marginTop: 14, gap: 10 }}>
      <View style={s.space}>
        <View style={s.grow}>
          <Label weight="heavy" size={19}>
            {ru ? 'Еженедельные подборки' : 'Weekly Picks for You'}
          </Label>
          <Label muted size={12}>
            {ru ? 'Обновляются каждые 7 дней' : 'Refreshed every 7 days'}
          </Label>
        </View>
        <SecondaryButton
          icon="options-outline"
          label={ru ? 'Настроить' : 'Tune'}
          press={() => setPickerOpen(true)}
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingVertical: 2 }}>
        {favGenres.map(genreId => {
          const g = genres.find(x => x.id === genreId);
          const mix: WeeklyMixCache | undefined = stored[genreId];
          const busy = loadingIds[genreId] && !mix;
          const cover = mix?.coverArtworks?.[0];
          const secondaryCover = mix?.coverArtworks?.[1];
          return (
            <Pressable
              key={genreId}
              accessibilityRole="button"
              onPress={() => open(mix ? 'weekly:' + genreId : 'genre:' + genreId)}
              style={({ pressed }) => ({
                width: 244,
                borderRadius: 20,
                overflow: 'hidden',
                backgroundColor: colors.panel,
                borderWidth: 1,
                borderColor: colors.border,
                opacity: pressed ? 0.78 : 1,
              })}
            >
              <View
                style={{
                  height: 132,
                  overflow: 'hidden',
                  backgroundColor: colors.dark ? '#141418' : '#1c3061',
                  backgroundImage: !cover
                    ? `linear-gradient(135deg, ${g?.accentColor || '#1c3061'}99, #09090d)`
                    : undefined,
                }}
              >
                {!!cover && (
                  <Image
                    source={{ uri: cover }}
                    style={[StyleSheet.absoluteFill, { transform: [{ scale: 1.24 }] }]}
                    resizeMode="cover"
                  />
                )}
                {!!cover && (
                  <View
                    style={[
                      StyleSheet.absoluteFill,
                      {
                        backgroundImage:
                          'linear-gradient(180deg, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0.52) 100%)',
                      },
                    ]}
                  />
                )}
                <View style={{ flex: 1, justifyContent: 'space-between', padding: 10 }}>
                  <View
                    style={[
                      s.row,
                      {
                        alignSelf: 'flex-start',
                        gap: 5,
                        paddingHorizontal: 9,
                        paddingVertical: 4,
                        borderRadius: 999,
                        backgroundColor: 'rgba(0,0,0,0.58)',
                      },
                    ]}
                  >
                    <Icon name={GENRE_ICONS[genreId] ?? 'sparkles-outline'} size={12} color="#ffffff" />
                    <Label size={11} weight="bold" style={{ color: '#ffffff' }}>
                      {g?.name || genreId}
                    </Label>
                  </View>
                  {!!secondaryCover && (
                    <Image
                      source={{ uri: secondaryCover }}
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 9,
                        borderWidth: 1.5,
                        borderColor: 'rgba(255,255,255,0.88)',
                      }}
                    />
                  )}
                </View>
              </View>
              <View style={{ padding: 12, gap: 3 }}>
                {busy ? (
                  <View style={[s.row, { gap: 8 }]}>
                    <ActivityIndicator size="small" color={colors.ink} />
                    <Label muted size={13}>{ru ? 'Собираем подборку…' : 'Building mix…'}</Label>
                  </View>
                ) : (
                  <>
                    <Label weight="heavy" size={16} numberOfLines={1}>
                      {mix?.title || g?.name || genreId}
                    </Label>
                    <Label muted size={12} numberOfLines={1}>
                      {mix?.subtitle || g?.tags.slice(0, 3).join(' · ')}
                    </Label>
                  </>
                )}
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      <GenrePickerModal
        visible={pickerOpen}
        initial={favGenres}
        onSave={favoriteGenres => setPrefs(p => ({ ...p, favoriteGenres }))}
        onClose={() => setPickerOpen(false)}
      />
    </View>
  );
}

// Single clean "Genres" section with globally-oriented mainstream picks + "All" button
export function Shelves({ open }: { open: Open }) {
  const { prefs, colors } = useOtofy();
  const ru = prefs.language === 'ru';
  const featured = FEATURED_GENRE_IDS.map(id => genres.find(g => g.id === id)).filter(Boolean);

  return (
    <>
      <View style={[s.space, { marginTop: 18, marginBottom: 10 }]}>
        <Label weight="heavy" size={19}>
          {ru ? 'Жанры' : 'Genres'}
        </Label>
        <Pressable
          testID="genres"
          onPress={() => open('genres')}
          accessibilityRole="button"
          style={[s.row, { gap: 4, minHeight: 36 }]}
        >
          <Label muted weight="bold" size={13}>{ru ? 'Все' : 'All'}</Label>
          <Icon name="arrow-forward" size={14} color={colors.muted} />
        </Pressable>
      </View>

      <View style={{ gap: 10 }}>
        {featured.map(g => {
          if (!g) return null;
          return (
            <Pressable
              key={g.id}
              testID={'mix-' + g.id}
              accessibilityRole="button"
              onPress={() => open('genre:' + g.id)}
              style={({ pressed }) => ({
                borderRadius: 18,
                backgroundColor: colors.panel,
                borderWidth: 1,
                borderColor: colors.border,
                overflow: 'hidden',
                flexDirection: 'row',
                opacity: pressed ? 0.75 : 1,
              })}
            >
              <View style={{ width: 4, backgroundColor: g.accentColor }} />
              <View style={[s.grow, { padding: 14, gap: 6 }]}>
                <View style={s.space}>
                  <View style={[s.row, { gap: 8 }]}>
                    <Icon name={GENRE_ICONS[g.id] ?? 'musical-notes-outline'} size={17} color={colors.ink} />
                    <Label weight="heavy" size={16}>{g.name}</Label>
                  </View>
                  <Label muted size={11} weight="bold">{g.category}</Label>
                </View>
                <View style={[s.row, { flexWrap: 'wrap', gap: 6 }]}>
                  {g.tags.slice(0, 3).map(tag => (
                    <View
                      key={tag}
                      style={{
                        paddingHorizontal: 8,
                        paddingVertical: 3,
                        borderRadius: 8,
                        backgroundColor: colors.dark ? 'rgba(255,255,255,0.07)' : 'rgba(28,48,97,0.06)',
                      }}
                    >
                      <Label muted size={11} weight="bold">{tag}</Label>
                    </View>
                  ))}
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

export function Home({ open }: { open: Open }) {
  const { t, liked, colors, prefs } = useOtofy();
  const ru = prefs.language === 'ru';
  const quickItems = [
    { key: 'liked', artId: 'liked', title: t.liked, sub: t.songCount(liked.length), target: 'liked' },
    { key: 'weekly', artId: 'discover', title: 'Discover Weekly', sub: ru ? 'Подборка недели' : 'Weekly Mix', target: 'weekly' },
    { key: 'history', artId: 'history', title: t.history, sub: t.recent, target: 'history' },
  ] as const;

  return (
    <>
      <Hero open={open} />

      <View style={{ gap: 8 }}>
        {quickItems.map(item => (
          <Pressable
            accessibilityRole="button"
            key={item.key}
            onPress={() => open(item.target)}
            testID={item.key === 'weekly' ? 'mix-weekly' : 'collection-' + item.key}
            style={({ pressed }) => [
              s.row,
              {
                minHeight: 60,
                paddingHorizontal: 10,
                paddingVertical: 8,
                gap: 13,
                borderRadius: 18,
                backgroundColor: colors.panel,
                borderWidth: 1,
                borderColor: colors.border,
                opacity: pressed ? 0.72 : 1,
              },
            ]}
          >
            <Art id={item.artId} size={44} />
            <View style={s.grow}>
              <Label size={15} weight="heavy" numberOfLines={1}>
                {item.title}
              </Label>
              <Label size={12} muted numberOfLines={1}>
                {item.sub}
              </Label>
            </View>
            <Icon name="chevron-forward" size={17} color={colors.dim} />
          </Pressable>
        ))}
      </View>

      <WeeklyPicksSection open={open} />
      <Shelves open={open} />
    </>
  );
}

export function CollectionHero({
  name,
  count,
  duration,
  play,
  mix,
  download,
  disabled,
  children,
}: {
  name: string;
  count: number;
  duration: number;
  play: () => void;
  mix: () => void;
  download: () => void;
  disabled: boolean;
  children: (size: number) => React.ReactNode;
}) {
  const { t, prefs, colors } = useOtofy();
  const { width } = useWindowDimensions();
  return (
    <GlassCard style={[s.center, { padding: 20, marginBottom: 14, gap: 6 }]}>
      <View
        style={{
          borderRadius: 18,
          overflow: 'hidden',
          boxShadow: colors.dark
            ? '0px 12px 28px rgba(0,0,0,0.6)'
            : '0px 10px 24px rgba(28,48,97,0.16)',
        }}
      >
        {children(Math.min(200, Math.round(width * 0.52)))}
      </View>
      <Label size={28} weight="heavy" style={{ textAlign: 'center', marginTop: 8 }}>
        {name}
      </Label>
      <Label muted size={13} style={{ marginBottom: 8 }}>
        {t.songCount(count)} · {durationLabel(duration, prefs.language === 'ru')}
      </Label>
      <View style={[s.row, s.center, { gap: 10, flexWrap: 'wrap' }]}>
        <Pill label={t.play} press={play} wide disabled={disabled} />
        <SquareButton name="shuffle" label={t.shuffle} press={mix} disabled={disabled} />
        <SquareButton name="download-outline" label={t.downloads} press={download} />
      </View>
    </GlassCard>
  );
}

const queries = {
  hyperpop: ['Charli XCX Unlock It', '100 gecs money machine', 'SOPHIE', 'A. G. Cook'],
  sugar: ['Charli XCX', 'Hannah Diamond', 'Slayyyter'],
  glitch: ['100 gecs', 'Dorian Electra', 'underscores'],
  night: ['Mr.Kitty After Dark', 'Beach House Space Song', 'Petit Biscuit Sunset Lover'],
};

export function Discover({ kind, open, back }: { kind: Mix; open: Open; back: () => void }) {
  const { prefs, setPrefs, t, songs, history, liked, playOnline, remember, setMenu, colors, ready } = useOtofy();
  const [tracks, setTracks] = useState<Hit[]>([]);
  const [attempt, retry] = useState(0);
  const [loading, setLoading] = useState(true);
  const { width, fontScale } = useWindowDimensions();
  const compact = width < 360 || fontScale > 1.1;
  const ru = prefs.language === 'ru';
  const [name, english, russian] = mixes[kind];
  const genre = kind === 'hyperpop';
  const [seeds] = useState(() => {
    if (kind !== 'weekly' && kind !== 'daily') return queries[kind];
    const favorites = [
      ...new Set([
        ...(prefs.waveArtists || []),
        ...[...liked, ...history].map(id => songs[id]?.artist).filter(a => a && a !== 'Otofy'),
      ]),
    ];
    const day = Math.floor(Date.now() / 86400000);
    const period = kind === 'daily' ? day : Math.floor(day / 7);
    const defaults = ['The Weeknd', 'Linkin Park', 'Daft Punk', 'Arctic Monkeys', 'Billie Eilish'];
    return [...new Set([...rotate(favorites, period), ...rotate(defaults, period)])].slice(0, 3);
  });
  useEffect(() => {
    const c = new AbortController();
    async function load() {
      setLoading(true);
      const groups = await Promise.all(
        rotate(seeds, attempt).map(async q => {
          const hits = await searchSource('YT', q, c.signal).catch(() => []);
          return rank(q, hits, false).filter(r => r.id).slice(0, 6);
        })
      );
      if (c.signal.aborted) return;
      const seen = new Set<string>();
      const ordered = Array.from({ length: 6 }, (_, i) => groups.map(group => group[i])).flat();
      setTracks(
        ordered.filter(r => {
          if (!r?.id || seen.has(r.id)) return false;
          seen.add(r.id);
          return true;
        })
      );
      setLoading(false);
    }
    void load();
    return () => c.abort();
  }, [attempt, seeds]);
  function shuffled() {
    const queue = [...tracks];
    for (let i = queue.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [queue[i], queue[j]] = [queue[j], queue[i]];
    }
    playOnline(queue);
  }
  function menu(rows: Hit[], single = false) {
    try {
      const { ids } = remember(rows);
      setMenu(single ? ids[0] : { ids, create: true });
    } catch {
      Alert.alert(t.storage);
    }
  }
  const disabled = !ready || !tracks.length;
  const size = Math.round(contentWidth(width) * 0.38);
  return (
    <ScrollView contentContainerStyle={s.content}>
      <View style={[s.space, { minHeight: 50, marginHorizontal: -10 }]}>
        <Button name="arrow-back" label={t.back} press={back} />
        <View style={s.row}>
          <Button name="refresh" label={t.retry} press={() => retry(n => n + 1)} />
          {genre ? (
            <Button
              name={prefs.pinnedGenre ? 'bookmark' : 'bookmark-outline'}
              label={prefs.pinnedGenre ? t.unpin : t.pin}
              press={() => setPrefs(p => ({ ...p, pinnedGenre: !p.pinnedGenre }))}
            />
          ) : (
            <Button name="ellipsis-horizontal" disabled={!tracks.length} label={t.more} press={() => menu(tracks)} />
          )}
        </View>
      </View>
      {genre ? (
        <>
          <GlassCard style={{ padding: 16, marginBottom: 12 }}>
            <View style={{ flexDirection: compact ? 'column-reverse' : 'row', alignItems: 'center', gap: 14 }}>
              <View style={{ flex: compact ? undefined : 1, gap: 6 }}>
                <Label size={28} weight="heavy" numberOfLines={1} adjustsFontSizeToFit>
                  {name}
                </Label>
                <Label muted size={13}>
                  {ru ? russian : english}
                </Label>
                <View style={[s.row, { gap: 8, flexWrap: 'wrap', marginTop: 6 }]}>
                  <Pill label={ru ? 'Волна' : 'Play Wave'} press={() => playOnline(tracks)} disabled={disabled} />
                  <SquareButton name="shuffle" label={t.shuffle} press={shuffled} disabled={disabled} />
                </View>
              </View>
              <Mosaic kind="hyperpop" size={size} />
            </View>
          </GlassCard>
          <Label size={20} weight="heavy" style={{ marginTop: 8, marginBottom: 6 }}>
            {ru ? 'Популярные треки' : 'Top tracks'}
          </Label>
        </>
      ) : (
        <CollectionHero
          name={name}
          count={tracks.length}
          duration={tracks.reduce((n, r) => n + (r.duration || 0), 0)}
          play={() => playOnline(tracks)}
          mix={shuffled}
          disabled={disabled}
          download={() =>
            Alert.alert(
              t.downloads,
              ru ? 'Для треков YouTube Music загрузка недоступна.' : 'YouTube Music tracks are streaming only.'
            )
          }
        >
          {sz => <Mosaic kind={kind} size={sz} />}
        </CollectionHero>
      )}
      {loading ? (
        <ActivityIndicator color={colors.ink} style={{ marginVertical: 20 }} />
      ) : !tracks.length ? (
        <Primary label={t.retry} icon="refresh" press={() => retry(n => n + 1)} />
      ) : (
        tracks.map((track, index) => (
          <View key={track.id} style={[s.row, { minHeight: 62 }]}>
            <Pressable
              accessibilityRole="button"
              disabled={!ready}
              style={({ pressed }) => [s.grow, s.row, { gap: 12, minHeight: 62, opacity: pressed ? 0.6 : 1 }]}
              onPress={() => playOnline(tracks, index)}
            >
              {track.cover ? (
                <Image source={{ uri: track.cover }} style={{ width: 46, height: 46, borderRadius: 9 }} />
              ) : (
                <Icon name="musical-notes" />
              )}
              <View style={s.grow}>
                <Label weight="bold" size={14} numberOfLines={1}>
                  {track.title}
                </Label>
                <Label muted size={12} numberOfLines={1}>
                  {track.artist}
                </Label>
              </View>
            </Pressable>
            <Button name="ellipsis-horizontal" label={t.more + ', ' + track.title} press={() => menu([track], true)} />
          </View>
        ))
      )}
    </ScrollView>
  );
}
