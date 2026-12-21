export type Line = {text:string;at:number};
export type LyricsResult = {
  trackName:string; artistName:string; duration:number;
  syncedLyrics?:string; plainLyrics?:string; instrumental?:boolean;
};

export function currentLine(lines:Line[], time:number) {
  if (!lines.length || lines[0].at<0) return -1;
  let start=0, end=lines.length;
  while (start<end) {
    const mid=(start+end)>>>1;
    if (lines[mid].at<=time) start=mid+1;
    else end=mid;
  }
  return start-1;
}

export function lyricLines(text:string, parse:(s:string)=>Line[]) {
  if (!text || text.length>262144 || /[\u0000\ufffd]/.test(text)) return [];
  const timed=parse(text).filter(line=>line.text && Number.isFinite(line.at));
  const rows=timed.length ? timed : text.split(/\r?\n/).map(s=>s.trim())
    .filter(s=>s && !/^\[(ar|ti|al|by|offset|length):.*\]$/i.test(s))
    .map(text=>({text,at:-1}));
  return rows.length<=1500 && rows.every(line=>line.text.length<=4096) ? rows : [];
}

export function chooseLyrics(results:LyricsResult[],duration:number) {
  const close=results.filter(item=>Math.abs(item.duration*1000-duration)<5000)
    .sort((a,b)=>Math.abs(a.duration*1000-duration)-Math.abs(b.duration*1000-duration));
  const sync=close.find(item=>item.syncedLyrics);
  if (sync) return sync.syncedLyrics!;
  return close.find(item=>item.plainLyrics)?.plainLyrics || results.find(item=>item.plainLyrics)?.plainLyrics || '';
}
