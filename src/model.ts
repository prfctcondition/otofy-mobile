export const themes = ['system', 'dark', 'light'] as const;
export type Library = 'liked' | 'history' | 'album' | 'artist' | 'genre' | 'wave';
export type Profile = {
  language: 'ru' | 'en';
  theme: typeof themes[number];
  reducedMotion: boolean;
};

export function profileFrom(value: unknown): Profile {
  const p = value && typeof value === 'object' ? value as Partial<Profile> : {};
  return {
    theme: p.theme && themes.includes(p.theme) ? p.theme : 'system',
    language: p.language === 'en' ? 'en' : 'ru',
    reducedMotion: p.reducedMotion === true,
  };
}

export function matches(query: string, ...words: string[]) {
  const haystack = words.join(' ').toLowerCase();
  return query.trim().toLowerCase().split(/\s+/).every(word => haystack.includes(word));
}

export function clock(ms: number) {
  const sec = Math.max(0, Math.floor(ms / 1000));
  return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
}
