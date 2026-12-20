import type { Song } from '../modules/otofy-player';

// Desktop fuzzySearch.ts allows a transposition or one typo on short words,
// two edits on longer ones. Keep three rows instead of a matrix per token.
function near(word: string, token: string) {
  const max = word.length <= 4 ? 1 : 2;
  if (word.length < 3 || word.length > 48 || Math.abs(word.length - token.length) > max) return false;
  let older: number[] = [];
  let previous = Array.from({ length: token.length + 1 }, (_, i) => i);
  let current: number[] = [];
  for (let i = 1; i <= word.length; i++) {
    current[0] = i;
    let min = i;
    for (let j = 1; j <= token.length; j++) {
      const cost = Number(word[i-1] !== token[j-1]);
      let value = Math.min(previous[j] + 1, current[j-1] + 1, previous[j-1] + cost);
      if (i > 1 && j > 1 && word[i-1] === token[j-2] && word[i-2] === token[j-1]) {
        value = Math.min(value, older[j-2] + 1);
      }
      current[j] = value;
      min = Math.min(min, value);
    }
    if (min > max) return false;
    [older, previous, current] = [previous, current, older];
  }
  return previous[token.length] <= max;
}

export function indexCatalog(songs: Record<string, Song>) {
  const rows = Object.values(songs).map(s => ({
    id: s.id, text: [s.title, s.artist, s.album].join(' ').toLowerCase(),
  }));
  return (query: string, fuzzy = false) => {
    const words = query.toLowerCase().trim().split(/\s+/);
    if (!fuzzy) return rows.filter(r => words.every(w => r.text.includes(w))).map(r => r.id);
    const cache = new Map<string,boolean>();
    return rows.filter(r => words.every(word => r.text.includes(word) || r.text.split(/\s+/).some(token => {
      const key = word + ' ' + token;
      if (!cache.has(key)) cache.set(key, near(word,token));
      return cache.get(key);
    }))).map(r => r.id);
  };
}
