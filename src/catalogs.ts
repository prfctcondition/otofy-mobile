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
