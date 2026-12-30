import player from '../modules/otofy-player';
import { describe, link, lookup, type Hit, type Source } from './online';

import { musicPage, type Cursor, type Page } from './pages';

async function requestMusic(kind:'search'|'browse',params:Record<string,string>,signal:AbortSignal):Promise<Page> {
  const res = await fetch('https://music.youtube.com/youtubei/v1/'+kind+'?prettyPrint=false',{
    signal, method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({context:{client:{clientName:'WEB_REMIX',clientVersion:'1.20250915.03.00',hl:'en'}},...params})
  });
  if (!res.ok) throw Error('HTTP '+res.status);
  return musicPage(await res.text(),kind);
}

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

async function youtubeSearch(query: string, signal: AbortSignal, raw: boolean):Promise<Page> {
  const songs = bounded(signal,7500,child=>requestMusic('search',{
    query,params:'EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D'
  },child)).catch((error:Error)=>({rows:[] as Hit[],error}));
  const videos = async () => ({rows:await bounded(signal,5000,child=>lookup('YT',query,child))});
  if (raw) {
    const [page,extra] = await Promise.all([songs,videos().catch(()=>({rows:[]}))]);
    if ('error' in page && !extra.rows.length) throw page.error;
    const ids = new Set(page.rows.map(r=>r.id));
    return {...page,rows:[...page.rows,...extra.rows.filter(r=>!ids.has(r.id))]};
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const slow = new Promise<null>(resolve => { timer = setTimeout(()=>resolve(null),2800); });
  const first = await Promise.race([songs,slow]);
  clearTimeout(timer);
  if (first?.rows.length) return first;
  const fallback = videos();
  if (first) return fallback;
  const fromMusic = songs.then(page => page.rows.length ? page : fallback);
  return Promise.race([fromMusic, fallback.catch(()=>fromMusic)]);
}

let serial = 0;
async function scPage(text:string,direct:boolean,offset:number,signal:AbortSignal):Promise<Page> {
  const key = String(++serial);
  const cancel = ()=>player.cancelSearch(key);
  signal.addEventListener('abort',cancel);
  try {
    const data = JSON.parse(await player.soundCloud(text,direct,offset,key));
    return {rows:data.rows,artist:data.artist,next:data.more ? {kind:'sc',offset:data.offset} : undefined};
  } finally { signal.removeEventListener('abort',cancel); }
}

const cache = new Map<string,{time:number;page:Page}>();
export async function searchPage(source:Source,query:string,signal:AbortSignal,raw=false,cursor?:Cursor,fresh=false):Promise<Page> {
  const direct = link(query);
  const key = source+(source==='YT' && raw ? ':raw:' : ':')+(direct ? query : query.toLowerCase());
  if (signal.aborted) throw Error('Cancelled');
  const old = !fresh && !cursor && cache.get(key);
  if (old && Date.now()-old.time<300000) return old.page;
  const c = new AbortController();
  const stop = () => c.abort();
  signal.addEventListener('abort',stop);
  const timer = setTimeout(stop, direct ? 10000 : 14000);
  try {
    if (cursor && cursor.kind!=='sc') return await requestMusic(cursor.kind,{continuation:cursor.token},c.signal);
    let page:Page;
    if (source==='SC') {
      page = await bounded(c.signal,direct ? 10000 : 9000,child=>scPage(direct?.url || query,!!direct,cursor?.offset || 0,child));
    } else if (source==='YT' && direct) {
      const playlist = direct.url.match(/[?&]list=([\w-]+)/)?.[1];
      const channel = direct.url.match(/\/(?:channel|browse)\/([\w-]+)/)?.[1];
      const handle = direct.url.match(/\/(@[^/?#]+)/)?.[1];
      if (handle) {
        const resolved = await fetch('https://www.youtube.com/youtubei/v1/navigation/resolve_url?prettyPrint=false',{
          signal:c.signal,method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({context:{client:{clientName:'WEB',clientVersion:'2.20250915.01.00'}},
            url:'https://www.youtube.com/'+handle})
        }).then(r=>r.json()).then(data=>data.endpoint?.browseEndpoint?.browseId).catch(()=>null);
        if (resolved && /^UC[\w-]+$/.test(resolved)) {
          const artist = await requestMusic('browse',{browseId:resolved},c.signal).catch(()=>null);
          if (artist?.rows.length) return artist;
        }
        return await youtubeSearch(decodeURIComponent(handle).slice(1),c.signal,false);
      }
      const browseId = playlist ? 'VL'+playlist : channel;
      if (browseId && !/[?&]v=/.test(direct.url)) return await requestMusic('browse',{browseId},c.signal);
      const hit = await describe(direct,c.signal).catch(()=>direct);
      const id = direct.url.match(/(?:[?&]v=|youtu\.be\/|\/shorts\/|\/embed\/)([\w-]{11})(?:[?&#/]|$)/)?.[1];
      if (!id) return {rows:[hit]};
      const info = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false',{
        signal:c.signal,method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({context:{client:{clientName:'IOS',clientVersion:'20.10.4',hl:'en'}},videoId:id})
      }).then(r=>r.json()).then(r=>r.videoDetails).catch(()=>null);
      page = {rows:[{...hit,id:'YT:'+id,duration:Number(info?.lengthSeconds)*1000 || 1,
        title:info?.title || hit.title,artist:info?.author || hit.artist,cover:'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg'}]};
    } else if (source==='YT') {
      page = await youtubeSearch(query, c.signal, raw);
    } else return {rows:await lookup(source,query,signal)};
    if (c.signal.aborted) throw Error('Cancelled');
    if (cache.size>=80) cache.delete(cache.keys().next().value!);
    if (!cursor && page.rows.length) cache.set(key,{time:Date.now(),page});
    return page;
  } finally { clearTimeout(timer); signal.removeEventListener('abort',stop); }
}

export async function searchSource(source:Source,query:string,signal:AbortSignal,raw=false):Promise<Hit[]> {
  return (await searchPage(source,query,signal,raw)).rows;
}

export type ArtistHit = { name: string; avatarUrl: string; channelId?: string };

export function upgradeArtistThumb(url: string, size = 400): string {
  if (!url) return '';
  if (url.includes('googleusercontent.com') || url.includes('ggpht.com')) {
    return url
      .replace(/=w\d+-h\d+[^&?\s]*/i, `=w${size}-h${size}-l90-rj`)
      .replace(/=s\d+-c[^&?\s]*/i, `=s${size}-c`);
  }
  return url;
}

export async function searchArtists(query: string, signal?: AbortSignal, thumbSize = 400): Promise<ArtistHit[]> {
  const res = await fetch('https://music.youtube.com/youtubei/v1/search?prettyPrint=false', {
    signal,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      context: { client: { clientName: 'WEB_REMIX', clientVersion: '1.20250915.03.00', hl: 'en' } },
      query,
      params: 'EgWKAQIgAWoKEAkQBRAKEAMQBA%3D%3D',
    }),
  });
  if (!res.ok) return [];
  const text = await res.text();
  const hits: ArtistHit[] = [];
  const seen = new Set<string>();
  JSON.parse(text, (key, row) => {
    if (key !== 'musicResponsiveListItemRenderer' || !row) return row;
    const name = row.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text?.trim();
    const rawThumb = row.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails?.at(-1)?.url || '';
    const channelId = row.navigationEndpoint?.browseEndpoint?.browseId;
    if (name && rawThumb && !seen.has(name.toLowerCase())) {
      seen.add(name.toLowerCase());
      hits.push({ name, avatarUrl: upgradeArtistThumb(rawThumb, thumbSize), channelId });
    }
    return row;
  });
  return hits;
}

const RADIO_FOREIGN_RE = /[\u0600-\u06FF\u0900-\u097F\u0980-\u09FF\u0A00-\u0D7F\u0E00-\u0E7F\u0E80-\u0EFF\u1000-\u109F\u1780-\u17FF]/;
const RADIO_NOISE_RE = /(:\s*official\b|\bofficial\s*channel\b|\breaction\b|\btutorial\b|\bkaraoke\b|\bfull\s*episode\b|\bpodcast\b|\bfull\s*album\b|\bhour\s*loop\b)/i;

// Desktop parity (innertubeService.ts getRelatedTracks): YT Music native RDAMVM automix radio
async function fetchYoutubeRadio(videoId: string, seedRef: string, signal: AbortSignal): Promise<Hit[]> {
  const res = await fetch('https://music.youtube.com/youtubei/v1/next?prettyPrint=false', {
    signal,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      context: { client: { clientName: 'WEB_REMIX', clientVersion: '1.20250915.03.00', hl: 'en' } },
      videoId,
      playlistId: 'RDAMVM' + videoId,
      isAudioOnly: true,
      enablePersistentPlaylistPanel: true,
    }),
  });
  if (!res.ok) return [];
  const text = await res.text();
  const seedForeign = RADIO_FOREIGN_RE.test(seedRef);
  const official: Hit[] = [];
  const fallback: Hit[] = [];
  const seen = new Set<string>([videoId]);

  JSON.parse(text, (key, row) => {
    if (key !== 'playlistPanelVideoRenderer' || !row) return row;
    const vid = row.videoId;
    if (!vid || !/^[\w-]{11}$/.test(vid) || seen.has(vid)) return row;
    const title = row.title?.runs?.[0]?.text?.trim();
    const bylineRuns: { text?: string; navigationEndpoint?: { browseEndpoint?: { browseId?: string } } }[] =
      row.longBylineText?.runs || row.shortBylineText?.runs || [];
    const artist = bylineRuns[0]?.text?.trim() || '';
    const browseId = bylineRuns[0]?.navigationEndpoint?.browseEndpoint?.browseId || '';
    const clock = row.lengthText?.runs?.[0]?.text || '';
    const duration = /^\d+(:\d\d){1,2}$/.test(clock)
      ? clock.split(':').reduce((n: number, v: string) => 60 * n + Number(v), 0) * 1000
      : 180000;
    if (!title || !artist) return row;
    if (duration < 45_000 || duration > 10 * 60_000) return row;
    if (RADIO_NOISE_RE.test(title) || RADIO_NOISE_RE.test(artist)) return row;
    if (!seedForeign && (RADIO_FOREIGN_RE.test(title) || RADIO_FOREIGN_RE.test(artist))) return row;

    seen.add(vid);
    const thumb = row.thumbnail?.thumbnails?.at(-1)?.url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
    const hit: Hit = {
      id: 'YT:' + vid,
      source: 'YT',
      title,
      artist,
      artistUrl: /^UC[\w-]+$/.test(browseId) ? 'https://music.youtube.com/channel/' + browseId : undefined,
      duration,
      url: 'https://music.youtube.com/watch?v=' + vid,
      cover: thumb,
    };
    if (/^UC[\w-]+$/.test(browseId)) official.push(hit);
    else fallback.push(hit);
    return row;
  });

  return official.length >= 6 ? official : [...official, ...fallback];
}

// Desktop parity: YT Music RDAMVM automix + SoundCloud /tracks/<id>/related
export async function getTrackRadio(
  trackId: string,
  title: string,
  artist: string,
  signal: AbortSignal
): Promise<Hit[]> {
  const seedRef = `${artist} ${title}`.trim();
  if (trackId.startsWith('YT:')) {
    const vid = trackId.slice(3);
    const ytRadio = await fetchYoutubeRadio(vid, seedRef, signal).catch(() => []);
    if (ytRadio.length > 0) return ytRadio;
  }
  if (trackId.startsWith('SC:')) {
    const scId = trackId.slice(3);
    const scRes = await bounded(signal, 9000, child => scPage('related:' + scId, true, 0, child)).catch(() => null);
    const validSc = (scRes?.rows || []).filter(r => r.id && r.id !== trackId && (!r.duration || r.duration > 35_000));
    if (validSc.length > 0) return validSc;
  }
  // Fallback (local tracks or when primary catalog returned empty): find YT match and start native RDAMVM radio
  if (seedRef) {
    const ytHits = await searchSource('YT', seedRef, signal, false).catch(() => []);
    const seedHit = ytHits.find(h => h.id?.startsWith('YT:'));
    if (seedHit?.id) {
      return await fetchYoutubeRadio(seedHit.id.slice(3), seedRef, signal).catch(() => []);
    }
  }
  return [];
}
