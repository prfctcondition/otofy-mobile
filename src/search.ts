import type { Song } from '../modules/otofy-player';

export function indexCatalog(songs: Record<string, Song>) {
  const rows = Object.values(songs).map(s => ({
    id: s.id, text: [s.title, s.artist, s.album].join(' ').toLowerCase(),
  }));
  return (query: string) => {
    const words = query.toLowerCase().trim().split(/\s+/);
    return rows.filter(r => words.every(w => r.text.includes(w))).map(r => r.id);
  };
}
