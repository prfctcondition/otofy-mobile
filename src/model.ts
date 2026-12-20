export const tracks = ['dawn', 'dusk'] as const;
export type Track = typeof tracks[number];
export const title = { dawn: 'Dawn', dusk: 'Dusk' };
export const themes = ['system', 'dark', 'light'] as const;
export type Library = 'liked' | 'history' | 'album' | 'artist' | 'genre' | 'wave';
export type Profile = {
  language: 'ru' | 'en';
  theme: typeof themes[number];
  liked: Track[];
  history: Track[];
  reducedMotion: boolean;
};

export function profileFrom(value: unknown): Profile {
  const p = value && typeof value === 'object' ? value as Partial<Profile> : {};
  const ids = (list: unknown) => Array.isArray(list)
    ? [...new Set(list.filter((id): id is Track => tracks.includes(id)))] : [];
  return {
    theme: p.theme && themes.includes(p.theme) ? p.theme : 'system',
    language: p.language === 'en' ? 'en' : 'ru',
    liked: ids(p.liked), history: ids(p.history), reducedMotion: p.reducedMotion === true,
  };
}

export function changeList(p: Profile, key: 'history' | 'liked', id: Track): Profile {
  const rest = p[key].filter(item => item !== id);
  const remove = key === 'liked' && rest.length !== p[key].length;
  return { ...p, [key]: remove ? rest : [id, ...rest] };
}

export function matches(query: string, ...words: string[]) {
  const haystack = words.join(' ').toLowerCase();
  return query.trim().toLowerCase().split(/\s+/).every(word => haystack.includes(word));
}

export function clock(ms: number) {
  const sec = Math.max(0, Math.floor(ms / 1000));
  return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
}
