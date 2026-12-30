import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, TextInput, View } from 'react-native';
import { genres } from './catalogData';
import { searchPage } from './catalogs';
import { useOtofy } from './context';
import { uniqueHits } from './external';
import { rotate } from './mosaic';
import { type Hit, rank, waveTracks } from './online';
import { Choice } from './Panel';
import { Button, GlassCard, Heading, Icon, Label, Pill, Primary, SquareButton, s } from './ui';

const moods = [
  ['Trending', 'popular songs this week', 'new music charts'],
  ['Focus', 'instrumental study beats', 'ambient piano'],
  ['Energy', 'workout dance', 'drum and bass workout'],
  ['Chill', 'chillout lounge', 'lofi chill'],
  ['Late Night', 'night drive synthwave', 'dream pop'],
];
const daily = ['Indie pop', 'Electronic', 'Alternative rock', 'Hip hop', 'Dance'];
const CATEGORY_COLORS: Record<string, string> = {
  'Bass & Dubstep': '#7c3aed',
  'Hard & Rave': '#ef4444',
  'Electronic & Internet': '#ec4899',
  'Rock, Metal & Alt': '#64748b',
  'Hip-Hop & Rap': '#f97316',
};
type Open = (id: string) => void;

export function MoreMixes({ open }: { open: Open }) {
  const { t, colors, prefs } = useOtofy();
  return (
    <>
      {genres
        .filter(g => prefs.pins?.includes(g.id))
        .map(g => (
          <Choice key={g.id} title={g.name} active={false} press={() => open('genre:' + g.id)} />
        ))}
      <Pressable
        testID="genres"
        accessibilityRole="button"
        onPress={() => open('genres')}
        style={({ pressed }) => [
          s.row,
          {
            backgroundColor: colors.panel,
            borderWidth: 1,
            borderColor: colors.border,
            padding: 15,
            marginTop: 12,
            gap: 12,
            borderRadius: 18,
            opacity: pressed ? 0.75 : 1,
          },
        ]}
      >
        <Icon name="grid-outline" size={20} />
        <Label weight="heavy" size={15} style={s.grow}>
          {t.genres} · {genres.length}
        </Label>
        <Icon name="chevron-forward" size={18} color={colors.dim} />
      </Pressable>
    </>
  );
}

// Desktop-parity Moods & Genres screen (matches screenshots 3-5)
export function Genres({ open, back }: { open: Open; back: () => void }) {
  const { colors, t, prefs } = useOtofy();
  const ru = prefs.language === 'ru';
  const [query, find] = useState('');
  const [category, choose] = useState('');
  const categories = useMemo(() => [...new Set(genres.map(g => g.category))], []);
  const filtered = useMemo(
    () =>
      genres.filter(
        g =>
          (!category || g.category === category) &&
          [g.name, g.category, ...g.tags].join(' ').toLowerCase().includes(query.trim().toLowerCase())
      ),
    [category, query]
  );

  return (
    <ScrollView contentContainerStyle={[s.content, { gap: 12 }]} keyboardShouldPersistTaps="handled">
      <View style={[s.row, { marginLeft: -10 }]}>
        <Button name="arrow-back" label={t.back} press={back} />
        <View style={s.grow}>
          <Heading>{ru ? 'Настроения и жанры' : 'Moods & Genres'}</Heading>
        </View>
        <Label muted size={12} weight="bold">
          {filtered.length} {ru ? 'сцен' : 'scenes'}
        </Label>
      </View>

      <View
        style={[
          s.row,
          {
            backgroundColor: colors.panel,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: 16,
            paddingLeft: 14,
            gap: 8,
          },
        ]}
      >
        <Icon name="search" size={18} color={colors.muted} />
        <TextInput
          testID="genre-filter"
          style={[s.grow, { color: colors.ink, minHeight: 46, fontSize: 14 }]}
          placeholder={ru ? 'Поиск по жанрам и тегам…' : 'Filter moods & genres…'}
          placeholderTextColor={colors.muted}
          value={query}
          onChangeText={find}
        />
        {!!query && <Button name="close" label={t.reset} press={() => find('')} />}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
        <Choice title={t.all} active={category === ''} press={() => choose('')} />
        {categories.map(c => {
          const active = category === c;
          return (
            <Pressable
              key={c}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => choose(c)}
              style={[
                s.row,
                s.center,
                {
                  minHeight: 40,
                  paddingHorizontal: 14,
                  borderRadius: 999,
                  gap: 7,
                  backgroundColor: active ? colors.primary : colors.chip,
                  borderWidth: 1,
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}
            >
              <View
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 4,
                  backgroundColor: active ? colors.onPrimary : CATEGORY_COLORS[c] || colors.primary,
                }}
              />
              <Label weight="bold" size={13} style={{ color: active ? colors.onPrimary : colors.ink }}>
                {c}
              </Label>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={{ gap: 10 }}>
        {filtered.map(g => (
          <Pressable
            accessibilityRole="button"
            key={g.id}
            onPress={() => open('genre:' + g.id)}
            style={({ pressed }) => ({
              borderRadius: 18,
              backgroundColor: colors.panel,
              borderWidth: 1,
              borderColor: colors.border,
              overflow: 'hidden',
              flexDirection: 'row',
              opacity: pressed ? 0.74 : 1,
            })}
          >
            <View style={{ width: 4, backgroundColor: g.accentColor }} />
            <View style={[s.grow, { padding: 14, gap: 6 }]}>
              <View style={s.space}>
                <Label weight="heavy" size={16}>
                  {g.name}
                </Label>
                <Label muted size={11} weight="bold">
                  {g.category}
                </Label>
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
                    <Label muted size={11} weight="bold">
                      {tag}
                    </Label>
                  </View>
                ))}
              </View>
            </View>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

export function Scene({ id, back }: { id: string; back: () => void }) {
  const { t, songs, prefs, setPrefs, history, liked, playOnline, remember, setMenu, ready, colors } = useOtofy();
  const [kind, part] = id.split(':');
  const isWaveView = kind === 'wave';
  const g = genres.find(x => x.id === part);
  const weeklyMix = kind === 'weekly' ? prefs.weeklyMixes?.[part] : undefined;
  const waveTracksCached = isWaveView ? prefs.waveCache?.tracks : undefined;
  const title = isWaveView ? t.wave : (weeklyMix?.title ?? g?.name ?? (kind === 'daily' ? 'Daily Mix 0' + (Number(part) + 1) : moods[Number(part)]?.[0] || part));
  const [attempt, retry] = useState(0);
  const [source, filter] = useState('');
  const [rows, show] = useState<Hit[]>(() => (waveTracksCached ? waveTracksCached : weeklyMix ? weeklyMix.tracks : []));
  const [loading, set] = useState(!weeklyMix && !waveTracksCached);
  const [seed] = useState(() => [
    ...new Set([...(prefs.waveArtists || []), ...[...liked, ...history].map(k => songs[k]?.artist).filter(Boolean)]),
  ]);
  const [day] = useState(() => Math.floor(Date.now() / 86400000));
  const queries = useMemo(() => {
    if (g) return g.searchQueries;
    if (kind === 'mood') return moods[Number(part)]?.slice(1) || [];
    return [...rotate(seed, day + Number(part) * 2 + attempt).slice(0, 2), daily[Number(part)] || 'Electronic'];
  }, [attempt, g, kind, part, seed, day]);

  useEffect(() => {
    if ((weeklyMix || waveTracksCached) && attempt === 0) return;
    const c = new AbortController();
    const activeQueries = isWaveView ? (prefs.waveArtists || []).slice(0, 6) : queries;
    const tasks = activeQueries.flatMap(q =>
      (['YT', 'SC'] as const).map(async provider => {
        const page = await searchPage(provider, q, c.signal, false, undefined, attempt > 0).catch(() => null);
        return rank(q, page?.rows || [], false).slice(0, 10);
      })
    );
    Promise.all(tasks).then(groups => {
      if (c.signal.aborted) return;
      show(uniqueHits(rotate(Array.from({ length: 10 }, (_, i) => groups.flatMap(r => r.slice(i, i + 1))).flat(), attempt)));
      set(false);
    });
    return () => c.abort();
  }, [queries, attempt, weeklyMix, waveTracksCached, isWaveView, prefs.waveArtists]);

  const tracks = rows.filter(r => !source || r.source === source);
  const pins = prefs.pins || [];
  const pinned = !!g && pins.includes(g.id);
  const disabled = !ready || !tracks.length;

  function save(list: Hit[], single = false) {
    try {
      const { ids } = remember(list);
      setMenu(single ? ids[0] : { ids, create: true });
    } catch {
      Alert.alert(t.storage);
    }
  }

  return (
    <ScrollView contentContainerStyle={[s.content, { gap: 12 }]}>
      <View style={[s.row, { marginHorizontal: -10 }]}>
        <Button name="arrow-back" label={t.back} press={back} />
        <View style={s.grow} />
        {g && (
          <Button
            name={pinned ? 'bookmark' : 'bookmark-outline'}
            label={pinned ? t.unpin : t.pin}
            press={() => setPrefs(p => ({ ...p, pins: pinned ? pins.filter(k => k !== g.id) : [...pins, g.id] }))}
          />
        )}
        <Button
          name="refresh"
          label={t.retry}
          press={() => {
            show([]);
            set(true);
            retry(n => n + 1);
          }}
        />
        <Button name="add" label={t.add} disabled={disabled} press={() => save(tracks)} />
      </View>

      <GlassCard style={{ padding: 16, gap: 12 }}>
        <View style={[s.row, { gap: 14 }]}>
          <View style={[s.grow, { gap: 4 }]}>
            {weeklyMix && (
              <Label size={11} weight="heavy" muted style={{ textTransform: 'uppercase', letterSpacing: 0.8 }}>
                Otofy Weekly · {weeklyMix.genreLabel}
              </Label>
            )}
            <Label size={24} weight="heavy">
              {title}
            </Label>
            <Label size={12} muted>
              {weeklyMix ? weeklyMix.subtitle : g ? g.tags.join(' · ') : queries.join(' · ')}
            </Label>
          </View>
          <View
            style={{
              width: 96,
              height: 96,
              borderRadius: 16,
              overflow: 'hidden',
              backgroundColor: g?.accentColor || colors.primary,
              flexWrap: 'wrap',
              flexDirection: 'row',
            }}
          >
            {rows
              .filter(r => r.cover)
              .slice(0, 4)
              .map(r => (
                <Image key={r.id || r.url} source={{ uri: r.cover }} style={{ width: 48, height: 48 }} />
              ))}
          </View>
        </View>
        <View style={[s.row, { gap: 8, flexWrap: 'wrap' }]}>
          <Pill icon="play" label={t.play} press={() => playOnline(tracks)} disabled={disabled} />
          <SquareButton
            name="shuffle"
            label={t.shuffle}
            disabled={disabled}
            press={() => {
              const mix = [...tracks];
              for (let i = mix.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [mix[i], mix[j]] = [mix[j], mix[i]];
              }
              playOnline(mix);
            }}
          />
          <Primary
            icon="pulse"
            label={t.wave}
            disabled={disabled}
            press={() => playOnline(waveTracks([tracks.filter((_, i) => i % 4 !== 1)], tracks.filter((_, i) => i % 4 === 1)))}
          />
        </View>
      </GlassCard>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {['', 'YT', 'SC'].map(x => (
          <Choice key={x} title={x || t.all} active={x === source} press={() => filter(x)} />
        ))}
      </ScrollView>

      {loading ? <ActivityIndicator color={colors.ink} style={{ marginVertical: 20 }} /> : !tracks.length ? <Label muted>{t.noResults}</Label> : null}
      {tracks.map((r, i) => (
        <View key={(r.id || r.url) + i} style={s.row}>
          <Pressable
            accessibilityRole="button"
            onPress={() => playOnline(tracks, i)}
            style={({ pressed }) => [s.row, s.grow, { minHeight: 62, gap: 12, opacity: pressed ? 0.6 : 1 }]}
          >
            {r.cover && <Image source={{ uri: r.cover }} style={{ width: 46, height: 46, borderRadius: 9 }} />}
            <View style={s.grow}>
              <Label weight="bold" size={14} numberOfLines={1}>
                {r.title}
              </Label>
              <Label muted size={12} numberOfLines={1}>
                {r.source} · {r.artist}
              </Label>
            </View>
          </Pressable>
          <Button name="ellipsis-horizontal" label={t.more} press={() => save([r], true)} />
        </View>
      ))}
    </ScrollView>
  );
}
