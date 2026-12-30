import { useEffect, useMemo, useState } from 'react';
import { Alert, Image, Modal, Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import player from '../modules/otofy-player';
import { CURATED_AVATAR_MAP } from '../src/ArtistPickerModal';
import { searchArtists } from '../src/catalogs';
import { useOtofy } from '../src/context';
import * as library from '../src/library';
import { Choice, Panel } from '../src/Panel';
import { summarize, type Listening } from '../src/stats';
import { Art, GlassCard, Icon, Label, Primary, SecondaryButton, s, type Glyph } from '../src/ui';

function MetricCard({
  icon,
  label,
  value,
  sub,
}: {
  icon: Glyph;
  label: string;
  value: string;
  sub: string;
}) {
  const { colors } = useOtofy();
  return (
    <GlassCard style={{ width: '48.3%', padding: 14, gap: 6 }}>
      <View style={[s.row, { gap: 6 }]}>
        <Icon name={icon} size={15} color={colors.muted} />
        <Label muted size={11} weight="bold" numberOfLines={1} style={s.grow}>
          {label}
        </Label>
      </View>
      <Label weight="heavy" size={20} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Label>
      <Label muted size={11} numberOfLines={1}>
        {sub}
      </Label>
    </GlassCard>
  );
}

function Bars({ data, compact = false }: { data: [string, number][]; compact?: boolean }) {
  const { colors } = useOtofy();
  const max = data.reduce((m, r) => Math.max(m, r[1]), 1);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: compact ? 5 : 10, paddingVertical: 4 }}>
      {data.map(([label, ms]) => (
        <View
          key={label}
          accessible
          accessibilityLabel={label + ' · ' + Math.round(ms / 1000) + ' s'}
          style={{ width: compact ? 22 : 38, alignItems: 'center', justifyContent: 'flex-end', height: 96, gap: 6 }}
        >
          <View
            style={{
              height: Math.max(4, Math.round((ms / max) * 70)),
              width: compact ? 12 : 22,
              borderRadius: 6,
              backgroundColor: ms > 0 ? colors.primary : colors.rail,
            }}
          />
          <Label size={10} muted weight="mono">
            {label}
          </Label>
        </View>
      ))}
    </ScrollView>
  );
}

export default function Stats() {
  const { songs, t, edit, prefs, colors } = useOtofy();
  const ru = prefs.language === 'ru';
  const [period, choose] = useState(7);
  const [asOf, refresh] = useState(() => Date.now());
  const [artist, select] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [fetchedAvatars, setFetchedAvatars] = useState<Record<string, string>>({});

  useEffect(() => {
    const target = library.db;
    player
      .flushTime()
      .then(() => (target === library.db ? library.collect() : undefined))
      .then(() => refresh(Date.now()))
      .catch(() => Alert.alert(t.storage));
  }, [t]);

  const { data, weekDays, uniqueCount } = useMemo(() => {
    const date = new Date(asOf);
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - period + 1);
    const rows = library.db.getAllSync<Listening>(
      'SELECT trackId,time,ms FROM listening WHERE time>=?',
      period ? date.getTime() : 0
    );
    const filtered = rows.filter(r => !artist || songs[r.trackId]?.artist === artist);
    const summary = summarize(filtered, id => songs[id]?.artist || '');
    const dayTotals = Array(7).fill(0) as number[];
    const unique = new Set<string>();
    for (const r of filtered) {
      dayTotals[new Date(r.time).getDay()] += r.ms;
      unique.add(r.trackId);
    }
    const labels = ru ? ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const order = [1, 2, 3, 4, 5, 6, 0];
    const daysFormatted: [string, number][] = order.map((dow, i) => [labels[i], dayTotals[dow]]);
    return { data: summary, weekDays: daysFormatted, uniqueCount: unique.size };
  }, [period, songs, asOf, artist, ru]);

  // Fetch real artist avatars for Top Artists in Stats (missing from curated map)
  useEffect(() => {
    const missing = data.artists
      .slice(0, 10)
      .map(([name]) => name)
      .filter(name => !prefs.waveArtistAvatars?.[name] && !CURATED_AVATAR_MAP[name.toLowerCase()] && !fetchedAvatars[name]);
    if (!missing.length) return;
    const ctrl = new AbortController();
    void (async () => {
      for (const name of missing.slice(0, 6)) {
        if (ctrl.signal.aborted) return;
        const hits = await searchArtists(name, ctrl.signal, 200).catch(() => []);
        const best = hits[0]?.avatarUrl;
        if (best && !ctrl.signal.aborted) {
          setFetchedAvatars(prev => ({ ...prev, [name]: best }));
        }
      }
    })();
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.artists.map(([n]) => n).join('|')]);

  const totalSec = Math.floor(data.total / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const timeText = hrs > 0 ? `${hrs} ${ru ? 'ч' : 'hr'} ${mins} ${ru ? 'мин' : 'min'}` : `${Math.max(0, mins)} ${ru ? 'мин' : 'min'}`;
  const topArtist = data.artists[0];
  const vibe =
    !data.total
      ? '—'
      : data.peak >= 22 || data.peak < 5
        ? ru
          ? 'Ночной меломан'
          : 'Night Owl'
        : data.peak >= 18
          ? ru
            ? 'Вечерний вайб'
            : 'Evening Vibe'
          : data.peak >= 12
            ? ru
              ? 'Дневной поток'
              : 'Daytime Flow'
            : ru
              ? 'Утренний слушатель'
              : 'Early Bird';

  return (
    <Panel title={t.stats}>
      <Label muted size={13} style={{ marginTop: -4 }}>
        {ru ? 'История прослушиваний, любимые артисты и ритм дня' : 'Your listening history, top artists, and daily rhythm'}
      </Label>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
        {[7, 30, 365, 0].map((n, i) => (
          <Choice
            key={n}
            title={[ru ? 'Неделя' : 'This Week', ru ? 'Месяц' : 'This Month', '2026', ru ? 'Всё время' : 'All Time'][i]}
            active={period === n}
            press={() => choose(n)}
          />
        ))}
      </ScrollView>

      {!!artist && <Choice title={artist + ' ×'} active press={() => select('')} />}

      {!data.total ? (
        <GlassCard style={[s.center, { padding: 28, gap: 8 }]}>
          <Icon name="stats-chart-outline" size={34} color={colors.muted} />
          <Label weight="heavy" size={17}>{ru ? 'Пока мало данных' : 'No listening data yet'}</Label>
          <Label muted size={13} style={{ textAlign: 'center' }}>
            {ru ? 'Послушайте треки, и здесь появится ваша подробная статистика.' : 'Listen to tracks to start building your personal stats.'}
          </Label>
        </GlassCard>
      ) : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <MetricCard
              icon="time-outline"
              label={ru ? 'Время в музыке' : 'Listening Time'}
              value={timeText}
              sub={ru ? 'За выбранный период' : 'Selected period'}
            />
            <MetricCard
              icon="musical-notes-outline"
              label={ru ? 'Прослушано' : 'Tracks Played'}
              value={String(data.plays)}
              sub={`${uniqueCount} ${ru ? 'уникальных' : 'unique'}`}
            />
            <MetricCard
              icon="person-outline"
              label={ru ? 'Топ артист' : 'Top Artist'}
              value={topArtist ? topArtist[0] : '—'}
              sub={topArtist ? `${topArtist[1]} ${ru ? 'прослушиваний' : 'plays'}` : '—'}
            />
            <MetricCard
              icon="pulse-outline"
              label={ru ? 'Пик активности' : 'Peak Rhythm'}
              value={`${data.peak}:00`}
              sub={vibe}
            />
          </View>

          <GlassCard style={{ padding: 16, gap: 8 }}>
            <View style={s.space}>
              <Label weight="heavy" size={16}>{ru ? '24-часовой биоритм' : '24-Hour Rhythm'}</Label>
              <Label muted size={12}>{ru ? 'Пик:' : 'Peak:'} {data.peak}:00</Label>
            </View>
            <Bars compact data={data.hours.map((ms, i) => [String(i), ms])} />
          </GlassCard>

          <GlassCard style={{ padding: 16, gap: 8 }}>
            <Label weight="heavy" size={16}>{ru ? 'Активность по дням' : 'Day-of-Week Activity'}</Label>
            <Bars data={weekDays} />
          </GlassCard>

          {data.tracks.length > 0 && (
            <GlassCard style={{ padding: 16, gap: 6 }}>
              <Label weight="heavy" size={17} style={{ marginBottom: 4 }}>{ru ? 'Топ треков' : 'Top Tracks'}</Label>
              {data.tracks.slice(0, 10).map(([id, n], idx) => (
                <Pressable
                  accessibilityRole="button"
                  key={id}
                  style={({ pressed }) => [s.row, { minHeight: 54, gap: 10, opacity: pressed ? 0.65 : 1 }]}
                  onPress={() => {
                    if (songs[id]?.uri) {
                      edit('set', 0, [id]);
                      router.navigate('/player');
                    } else Alert.alert(t.unavailable);
                  }}
                >
                  <Label muted weight="mono" size={12} style={{ width: 20 }}>{idx + 1}</Label>
                  <Art id={id} size={40} />
                  <View style={s.grow}>
                    <Label weight="bold" size={14} numberOfLines={1}>{songs[id]?.title || t.unavailable}</Label>
                    <Label muted size={12} numberOfLines={1}>{songs[id]?.artist || t.unknown}</Label>
                  </View>
                  <Label muted weight="mono" size={12}>{n}</Label>
                </Pressable>
              ))}
            </GlassCard>
          )}

          {data.artists.length > 0 && (
            <GlassCard style={{ padding: 16, gap: 6 }}>
              <Label weight="heavy" size={17} style={{ marginBottom: 4 }}>{ru ? 'Топ артистов' : 'Top Artists'}</Label>
              {data.artists.slice(0, 10).map(([name, n], idx) => {
                const photo = prefs.waveArtistAvatars?.[name] || CURATED_AVATAR_MAP[name.toLowerCase()] || fetchedAvatars[name];
                return (
                  <Pressable
                    accessibilityRole="button"
                    key={name}
                    style={({ pressed }) => [s.row, { minHeight: 52, gap: 10, opacity: pressed ? 0.65 : 1 }]}
                    onPress={() => select(name)}
                  >
                    <Label muted weight="mono" size={12} style={{ width: 20 }}>{idx + 1}</Label>
                    {photo ? (
                      <Image source={{ uri: photo }} style={{ width: 38, height: 38, borderRadius: 19 }} />
                    ) : (
                      <View style={[s.center, { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.primary }]}>
                        <Label weight="heavy" size={13} style={{ color: colors.onPrimary }}>{name.slice(0, 2).toUpperCase()}</Label>
                      </View>
                    )}
                    <Label weight="bold" size={14} style={s.grow} numberOfLines={1}>{name}</Label>
                    <Label muted weight="mono" size={12}>{n}</Label>
                  </Pressable>
                );
              })}
            </GlassCard>
          )}
        </>
      )}

      <Primary label={t.clearStats} icon="trash-outline" press={() => setConfirmClear(true)} />

      <Modal visible={confirmClear} transparent statusBarTranslucent animationType={prefs.reducedMotion ? 'none' : 'fade'} onRequestClose={() => setConfirmClear(false)}>
        <View style={[s.grow, s.center, { backgroundColor: 'rgba(0,0,0,0.65)', paddingHorizontal: 22 }]}>
          <GlassCard elevated style={{ width: '100%', maxWidth: 360, padding: 20, gap: 14 }}>
            <View style={[s.row, { gap: 10 }]}>
              <View style={[s.center, { width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(244,63,94,0.14)' }]}>
                <Icon name="trash-outline" size={20} color="#f43f5e" />
              </View>
              <View style={s.grow}>
                <Label weight="heavy" size={17}>{t.clearStats}</Label>
                <Label muted size={12}>{ru ? 'Это действие нельзя отменить' : 'This action cannot be undone'}</Label>
              </View>
            </View>
            <Label muted size={14}>
              {ru
                ? 'Вся история прослушиваний и графики статистики на этом устройстве будут удалены.'
                : 'All listening history and statistics charts on this device will be permanently cleared.'}
            </Label>
            <View style={[s.row, { justifyContent: 'flex-end', gap: 10, marginTop: 4 }]}>
              <SecondaryButton label={t.cancel} press={() => setConfirmClear(false)} />
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setConfirmClear(false);
                  try {
                    library.db.runSync('DELETE FROM listening');
                    refresh(Date.now());
                  } catch {
                    Alert.alert(t.storage);
                  }
                }}
                style={[s.center, { minHeight: 42, paddingHorizontal: 18, borderRadius: 999, backgroundColor: '#f43f5e' }]}
              >
                <Label weight="heavy" size={13} style={{ color: '#ffffff' }}>{t.delete}</Label>
              </Pressable>
            </View>
          </GlassCard>
        </View>
      </Modal>
    </Panel>
  );
}
