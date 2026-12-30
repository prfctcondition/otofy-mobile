import { genres } from './catalogData';
import { searchArtists, searchSource } from './catalogs';
import { type WeeklyMixCache } from './library';
import { rank } from './online';

export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const TITLES_EN: Record<string, string[]> = {
  'Hip-Hop & Rap': ['Midnight 808s', 'Late Night {g}', 'Cold Concrete Flow', 'Afterdark {g}', 'Heavy Rotation: {g}', 'Velvet Smoke', 'Street Signal', '2AM Drive: {g}'],
  'Rock, Metal & Alt': ['Static & Reverb', 'Velvet Distortion', 'Midnight Feedback', 'Concrete Stage', 'Electric Haze', 'Raw Voltage: {g}', 'Garage Echoes', 'Heavy Rotation: {g}'],
  'Electronic & Internet': ['Neon Static', 'Digital Pulse', 'Hyperdrive: {g}', 'Chrome Reflections', 'Afterhours Grid', 'Glitch Horizon', 'Midnight Circuit', 'Cyber Glow: {g}'],
  'Bass & Dubstep': ['Subwoofer Pressure', 'Low-End Ritual', 'Heavy Drop: {g}', 'Basement Bass', 'Deep Frequency', 'Kinetic Sub', 'Night System: {g}', '4AM Rollers'],
  'Hard & Rave': ['Hypnotic Kick', 'Concrete Rave', 'Warehouse 4AM', 'Industrial Pulse', 'High-BPM Signal', 'Rave Shelter: {g}', 'Strobe & Steel', 'Raw Energy: {g}'],
};

const TITLES_RU: Record<string, string[]> = {
  'Hip-Hop & Rap': ['Ночные 808', 'Поздний {g}', 'Холодный бетон', 'Ночной {g}', 'На повторе: {g}', 'Бархатный дым', 'Уличный сигнал', 'Ночной драйв: {g}'],
  'Rock, Metal & Alt': ['Шум и реверб', 'Бархатный дисторшн', 'Ночной фидбэк', 'Бетонная сцена', 'Электрическая дымка', 'Высокий вольтаж: {g}', 'Эхо гаража', 'На повторе: {g}'],
  'Electronic & Internet': ['Неоновый шум', 'Цифровой пульс', 'Гипердрайв: {g}', 'Хромовый блеск', 'Ночная сеть', 'Глитч-горизонт', 'Полночный контур', 'Киберсвет: {g}'],
  'Bass & Dubstep': ['Давление сабвуфера', 'Ритуал низких частот', 'Тяжёлый дроп: {g}', 'Подвальный бас', 'Глубокая частота', 'Кинетический саб', 'Ночная система: {g}', 'Роллеры в 4 утра'],
  'Hard & Rave': ['Гипнотический кик', 'Бетонный рейв', 'Склад в 4 утра', 'Индустриальный пульс', 'Высокий BPM', 'Рейв-убежище: {g}', 'Стробоскоп и сталь', 'Сырая энергия: {g}'],
};

const AGGREGATOR_RE = /\b(trap\s*nation|bass\s*nation|ncs|nocopyrightsounds|ukf|mrsuicidesheep|proximity|monstercat|liquicity|dubstepgutter|spinnin|lofi\s*girl|various\s*artists?|official\s*audio|visualizer|radio|music\s*channel)\b/i;

export function getWeekSeed(now = Date.now()): number {
  return Math.floor(now / SEVEN_DAYS_MS);
}

export function isWeeklyMixExpired(mix: WeeklyMixCache | undefined, now = Date.now()): boolean {
  if (!mix || !mix.generatedAt || !mix.tracks?.length) return true;
  return now - mix.generatedAt >= SEVEN_DAYS_MS;
}

export function pickWeeklyTitle(genreId: string, lang: 'ru' | 'en', weekSeed = getWeekSeed()): string {
  const g = genres.find(x => x.id === genreId);
  if (!g) return genreId;
  const pool = (lang === 'ru' ? TITLES_RU : TITLES_EN)[g.category] ?? (lang === 'ru' ? TITLES_RU['Electronic & Internet'] : TITLES_EN['Electronic & Internet']);
  let hash = weekSeed;
  for (let i = 0; i < genreId.length; i++) hash = (hash * 31 + genreId.charCodeAt(i)) >>> 0;
  const tpl = pool[hash % pool.length];
  return tpl.replace('{g}', g.name);
}

const inflight = new Map<string, Promise<WeeklyMixCache | null>>();

export async function buildWeeklyGenreMix(
  genreId: string,
  lang: 'ru' | 'en',
  signal?: AbortSignal
): Promise<WeeklyMixCache | null> {
  const existing = inflight.get(genreId);
  if (existing) return existing;

  const task = (async (): Promise<WeeklyMixCache | null> => {
    const g = genres.find(x => x.id === genreId);
    if (!g) return null;
    const now = Date.now();
    const weekSeed = getWeekSeed(now);
    const ctrl = new AbortController();
    const abort = () => ctrl.abort();
    signal?.addEventListener('abort', abort);
    try {
      const q = g.searchQueries[Math.abs(weekSeed) % g.searchQueries.length] || g.name;
      const [yt, sc] = await Promise.all([
        searchSource('YT', q, ctrl.signal, false).catch(() => []),
        searchSource('SC', g.name, ctrl.signal, false).catch(() => []),
      ]);
      if (ctrl.signal.aborted) return null;
      const combined = rank(q, [...yt, ...sc], false).filter(r => {
        if (!r.id) return false;
        if (r.duration && (r.duration < 60_000 || r.duration > 9 * 60_000)) return false;
        return true;
      });
      const seen = new Set<string>();
      const tracks: WeeklyMixCache['tracks'] = [];
      for (const r of combined) {
        if (!r.id || seen.has(r.id)) continue;
        seen.add(r.id);
        tracks.push({
          id: r.id,
          source: r.source === 'SC' ? 'SC' : r.source === 'Audius' ? 'Audius' : 'YT',
          title: r.title,
          artist: r.artist,
          url: r.url,
          duration: r.duration,
          cover: r.cover,
        });
        if (tracks.length >= 25) break;
      }
      if (!tracks.length) return null;

      const topArtists: string[] = [];
      for (const t of tracks) {
        if (t.artist && !AGGREGATOR_RE.test(t.artist) && !topArtists.includes(t.artist) && topArtists.length < 4) {
          topArtists.push(t.artist);
        }
      }
      // Desktop parity (weeklyGenreMixService.ts): fetch real artist portraits via YT Music Artist search
      const artistPortraits = (
        await Promise.all(
          topArtists.slice(0, 3).map(async artistName => {
            const hits = await searchArtists(artistName, ctrl.signal, 720).catch(() => []);
            const lower = artistName.toLowerCase().trim();
            const best =
              hits.find(h => h.name.toLowerCase().trim() === lower) ||
              hits.find(h => !AGGREGATOR_RE.test(h.name)) ||
              hits[0];
            return best?.avatarUrl || '';
          })
        )
      ).filter(Boolean);

      const coverArtworks: string[] = [];
      const seenArt = new Set<string>();
      for (const url of [...artistPortraits, ...tracks.map(t => t.cover || '')]) {
        if (url && !seenArt.has(url) && coverArtworks.length < 3) {
          seenArt.add(url);
          coverArtworks.push(url);
        }
      }
      const andMore = lang === 'ru' ? 'и др.' : '& more';
      const subtitle = topArtists.length ? `${topArtists.slice(0, 3).join(', ')} ${andMore}` : g.tags.slice(0, 3).join(' · ');

      return {
        genreId,
        title: pickWeeklyTitle(genreId, lang, weekSeed),
        genreLabel: g.name,
        subtitle,
        generatedAt: now,
        weekSeed,
        coverArtworks,
        topArtists,
        tracks,
      };
    } finally {
      signal?.removeEventListener('abort', abort);
      inflight.delete(genreId);
    }
  })();

  inflight.set(genreId, task);
  return task;
}
