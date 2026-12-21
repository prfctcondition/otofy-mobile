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
  let tokenRows:string[][] | undefined;
  // A new keystroke usually changes only the last word. Keep one byte per
  // row for each of the last twelve words, scoped to this catalog.
  const recent = new Map<string, Uint8Array>();
  function matches(word: string) {
    const hit = recent.get(word);
    if (hit) return hit;
    const mask = new Uint8Array(rows.length);
    const cache = new Map<string, boolean>();
    const approximate = word.length >= 3 && word.length <= 48;
    const tokens = approximate ? tokenRows ??= rows.map(r => r.text.split(/\s+/)) : undefined;
    const distance = word.length <= 4 ? 1 : 2;
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].text.includes(word)) {
        mask[i] = 1;
      } else if (tokens) {
        for (const token of tokens[i]) {
          if (Math.abs(token.length - word.length) > distance) continue;
          let match = cache.get(token);
          if (match === undefined) {
            match = near(word, token);
            cache.set(token, match);
          }
          if (match) { mask[i] = 1; break; }
        }
      }
    }
    if (recent.size >= 12) recent.delete(recent.keys().next().value!);
    recent.set(word, mask);
    return mask;
  }
  return (query: string, fuzzy = false) => {
    const words = query.toLowerCase().trim().split(/\s+/);
    if (!fuzzy) return rows.filter(r => words.every(w => r.text.includes(w))).map(r => r.id);
    // Intersect in place on a private copy. Avoid retaining unbounded masks for pasted text.
    const result = matches(words[0]).slice();
    for (let j = 1; j < words.length; j++) {
      if (!result.includes(1)) return [];
      const next = matches(words[j]);
      for (let i = 0; i < result.length; i++) result[i] &= next[i];
    }
    return rows.filter((_, i) => result[i]).map(row => row.id);
  };
}
