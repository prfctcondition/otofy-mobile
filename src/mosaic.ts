// Coordinates refer only to artwork in the approved design sheet, in source pixels.
export const artwork = {
  wave: [256,141,222,227], weekly: [25,577,220,204], daily: [268,577,221,204],
  hyperpop: [799,108,207,213], sugar: [539,396,218,203], glitch: [780,396,218,203],
  night: [1121,97,317,316],
} as const;
export type Artwork = keyof typeof artwork;

type Item = {artist:string;cover:string};
export function distinctCovers(ids:string[], songs:Record<string,Item>, history:string[]=[]) {
  const popularity = new Map<string,number>();
  for (const id of history) popularity.set(id,(popularity.get(id)||0)+1);
  const candidates = Array.from(new Set(ids)).filter(id=>songs[id]?.cover)
    .sort((a,b)=>(popularity.get(b)||0)-(popularity.get(a)||0));
  const images = new Set<string>(), artists = new Set<string>();
  const result:string[] = [];
  for (const unique of [true,false]) {
    for (const id of candidates) {
      const {cover,artist} = songs[id];
      if (images.has(cover) || (unique && artists.has(artist))) continue;
      images.add(cover); artists.add(artist); result.push(cover);
      if (result.length===3) return result;
    }
  }
  return result;
}

export function durationLabel(ms:number,ru:boolean) {
  const mins = Math.floor(ms/60000), hours = Math.floor(mins/60);
  if (!mins) return Math.floor(ms/1000)+(ru?' с':' s');
  return (hours ? hours+(ru?' ч ':' h '):'')+(mins%60)+(ru?' мин':' min');
}

// Daily/weekly picks stay stable within their period and change without a server job.
export function rotate<T>(items:T[], period:number) {
  if (!items.length) return [];
  const start = period%items.length;
  return [...items.slice(start),...items.slice(0,start)];
}
