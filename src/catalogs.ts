import player from '../modules/otofy-player';
import { describe, link, lookup, type Hit, type Source } from './online';

type Renderer = {
  playlistItemData?: {videoId:string};
  flexColumns?: {musicResponsiveListItemFlexColumnRenderer:{text:{runs:{text:string}[]}}}[];
  thumbnail?: {musicThumbnailRenderer:{thumbnail:{thumbnails:{url:string}[]}}};
};

async function music(query:string,signal:AbortSignal):Promise<Hit[]> {
  const res = await fetch('https://music.youtube.com/youtubei/v1/search?prettyPrint=false',{
    signal, method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({context:{client:{clientName:'WEB_REMIX',clientVersion:'1.20250915.03.00',hl:'en'}},
      query,params:'EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D'})
  });
  if (!res.ok) throw Error('HTTP '+res.status);
  const data = await res.json();
  const sections = data.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];
  const rows: Hit[] = [];
  for (const section of sections) for (const item of section.musicShelfRenderer?.contents || []) {
    const row:Renderer = item.musicResponsiveListItemRenderer || {};
    const id = row.playlistItemData?.videoId;
    const columns = row.flexColumns?.map(c => c.musicResponsiveListItemFlexColumnRenderer.text.runs.map(r => r.text));
    const title = columns?.[0]?.[0], artist = columns?.[1]?.[0] || '';
    const clock = columns?.[1]?.find(s=>/^\d+(:\d\d){1,2}$/.test(s));
    if (!id || !/^[\w-]{11}$/.test(id) || !title || !clock) continue;
    const duration = clock.split(':').reduce((n,v)=>60*n+Number(v),0)*1000;
    const cover = row.thumbnail?.musicThumbnailRenderer.thumbnail.thumbnails.slice(-1)[0]?.url;
    rows.push({source:'YT',id:'YT:'+id,title,artist,duration,cover,url:'https://music.youtube.com/watch?v='+id});
  }
  return rows;
}

// Bound each provider independently, including native calls that cannot be aborted.
async function bounded<T>(signal: AbortSignal, ms: number, task: (signal: AbortSignal) => Promise<T>) {
  if (signal.aborted) throw Error('Cancelled');
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal.addEventListener('abort', cancel);
  const timer = setTimeout(cancel, ms);
  try {
    const stopped = new Promise<never>((_, reject) => {
      controller.signal.addEventListener('abort', () => reject(Error(signal.aborted ? 'Cancelled' : 'Timeout')), { once: true });
    });
    return await Promise.race([task(controller.signal), stopped]);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}

async function youtubeCollection(url: string, signal: AbortSignal): Promise<Hit[] | undefined> {
  if (/[?&]v=[\w-]{11}/.test(url)) return;
  const playlist = url.match(/[?&]list=([\w-]+)/)?.[1];
  const channel = url.match(/\/(?:channel|browse)\/([\w-]+)/)?.[1];
  const handle = url.match(/\/(@[^/?#]+)/)?.[1];
  if (handle) return youtubeSearch(decodeURIComponent(handle),signal,false);
  const browseId = playlist ? 'VL'+playlist : channel;
  if (!browseId) return;
  const response = await fetch('https://music.youtube.com/youtubei/v1/browse?prettyPrint=false', {
    signal, method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({context:{client:{clientName:'WEB_REMIX',clientVersion:'1.20250915.03.00',hl:'en'}},browseId})
  });
  if (!response.ok) throw Error('HTTP '+response.status);
  const tracks = new Map<string,Hit>();
  JSON.parse(await response.text(), (key,row) => {
    if (key !== 'musicResponsiveListItemRenderer') return row;
    const id = row.playlistItemData?.videoId || row.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId;
    const columns = row.flexColumns?.map((column:NonNullable<Renderer['flexColumns']>[number]) =>
      column.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text);
    const clock = row.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text?.runs?.[0]?.text;
    if (id && /^[\w-]{11}$/.test(id) && columns?.[0] && !tracks.has(id)) {
      const duration = clock?.split(':').reduce((n:number,v:string)=>60*n+Number(v),0)*1000 || 1;
      tracks.set(id,{source:'YT',id:'YT:'+id,title:columns[0],artist:columns[1] || '',duration,
        cover:'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg',url:'https://music.youtube.com/watch?v='+id});
    }
    return row;
  });
  return [...tracks.values()];
}

async function youtubeSearch(query: string, signal: AbortSignal, raw: boolean) {
  const songs = bounded(signal, 7500, child => music(query, child)).catch(() => []);
  const videos = () => bounded(signal, 5000, child => lookup('YT', query, child));
  if (!raw) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const slow = new Promise<null>(resolve => { timer = setTimeout(()=>resolve(null),2800); });
    const first = await Promise.race([songs,slow]);
    clearTimeout(timer);
    if (first?.length) return first;
    const fallback = videos();
    if (first) return fallback;
    // Keep a slow first connection alive while the fallback runs.
    const fromMusic = songs.then(rows => rows.length ? rows : fallback);
    return Promise.race([fromMusic, fallback.catch(()=>fromMusic)]);
  }
  const [musicRows, videoRows] = await Promise.all([songs, videos().catch(() => [])]);
  const seen = new Set(musicRows.map(row => row.id));
  return [...musicRows, ...videoRows.filter(row => row.id && !seen.has(row.id))];
}

const cache = new Map<string,{time:number;rows:Hit[]}>();
export async function searchSource(source:Source,query:string,signal:AbortSignal,raw=false):Promise<Hit[]> {
  const direct = link(query);
  const key = source+(source==='YT' && raw ? ':raw:' : ':')+(direct ? query : query.toLowerCase());
  const old = cache.get(key);
  if (old && Date.now()-old.time<300000) return old.rows;
  const c = new AbortController();
  const stop = () => c.abort();
  if (signal.aborted) throw Error('Cancelled');
  signal.addEventListener('abort',stop);
  const timer = setTimeout(stop, direct ? 10000 : 14000);
  try {
    let rows:Hit[];
    if (source==='SC') {
      rows = JSON.parse(await bounded(c.signal, direct ? 10000 : 9000, () => player.soundCloud(direct?.url || query,!!direct)));
    } else if (source==='YT' && direct) {
      const collection = await youtubeCollection(direct.url,c.signal);
      if (collection?.length) return collection;
      const hit = await describe(direct,c.signal).catch(()=>direct);
      const id = direct.url.match(/(?:[?&]v=|youtu\.be\/|\/shorts\/|\/embed\/)([\w-]{11})(?:[?&#/]|$)/)?.[1];
      if (!id) return [hit];
      const info = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false',{
        signal:c.signal,method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({context:{client:{clientName:'IOS',clientVersion:'20.10.4',hl:'en'}},videoId:id})
      }).then(r=>r.json()).then(r=>r.videoDetails).catch(()=>null);
      rows = [{...hit,id:'YT:'+id,duration:Number(info?.lengthSeconds)*1000 || 1,
        title:info?.title || hit.title,artist:info?.author || hit.artist,cover:'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg'}];
    } else if (source==='YT') {
      rows = await youtubeSearch(query, c.signal, raw);
    } else return lookup(source,query,signal);
    if (c.signal.aborted) throw Error('Cancelled');
    if (cache.size>=80) cache.delete(cache.keys().next().value!);
    if (rows.length) cache.set(key,{time:Date.now(),rows});
    return rows;
  } finally { clearTimeout(timer); signal.removeEventListener('abort',stop); }
}
