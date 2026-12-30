export type Source = 'YT' | 'SC' | 'Audius';
export type Hit = {
  source: Source | 'Spotify'; title: string; artist: string; url: string;
  id?: string; artistUrl?:string; duration?: number; downloads?: boolean; plays?: number; cover?: string; genre?: string;
};
const norm = (s: string) => s.toLowerCase().normalize('NFKC').replace(/['’\x60]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function tokens(text: string, query = true) {
  const words = norm(text).split(' ').filter(Boolean);
  const candidates = words.filter(word => !query || !/^(ft|feat|featuring|vs|x|and|official|audio|video)$/.test(word));
  const significant = candidates.filter(word => words.length <= 2 || word.length >= 2 || /^\d+$/.test(word));
  return [...new Set(significant.length ? significant : candidates)];
}
const unknownArtists = new Set(['unknown artist','unknown','various artists','youtube','youtube music','soundcloud','untitled']);
const hard = ['slowed','reverb','sped up','nightcore','tiktok','8d','bass boosted','mashup','bootleg','karaoke','reaction'];
const soft = ['remix','edit','instrumental','acoustic','cover','live'];
export function rank(query: string, rows: Hit[], raw: boolean) {
  const q = norm(query), words = tokens(query);
  const parts = query.trim().split(/\s+[-–—]\s+(.+)$/).map(norm);
  const allowed = q + (/slowed|reverb/.test(q) ? ' slowed reverb' : '') + (q.includes('tiktok') ? ' sped up' : '');
  function coverage(text: string, keys = words) {
    const phrase = q.replaceAll(' ', '');
    if (keys === words && phrase.length >= 4 && text.replaceAll(' ', '').includes(phrase)) return 1;
    const available = new Set(tokens(text, false));
    return keys.length ? keys.filter(k => available.has(k)).length / keys.length : 1;
  }
  const seen = new Set<string>();
  const scores = rows.filter(row => {
    if (!row.id) return true;
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  }).map(row => {
    const title = norm(row.title), artist = unknownArtists.has(norm(row.artist)) ? '' : norm(row.artist);
    const match = coverage(title + ' ' + artist);
    const extra = (m: string) => (' '+title+' ').includes(' '+m+' ') && !allowed.includes(m);
    const spam = /reupload|type beat|free beat|\d+ hours?|hour loop|full album|megamix|continuous mix|pitched (up|down)/.test(title);
    const karaoke = /\bkaraoke\b/.test(artist) || /originally performed by/.test(title);
    const noisy = hard.some(extra) || spam || (karaoke && !allowed.includes('karaoke'));
    // A provider can repeat the entire query in a reupload title.
    // Prefer a distinct artist field and the remaining title in either order.
    const artistFirst = artist && q.startsWith(artist+' ');
    const artistLast = artist && q.endsWith(' '+artist);
    const trackQuery = artistFirst ? q.slice(artist.length+1) : artistLast ? q.slice(0,-artist.length-1) : '';
    const trackTitle = artist && title.startsWith(artist+' ') ? title.slice(artist.length+1) : title;
    const artistAndTitle = trackQuery && (trackTitle === trackQuery || trackTitle.startsWith(trackQuery+' '));

    const decorativeArtist = /[☆★✦✧♡♥♪♫🔥💀🥀]/.test(row.artist || '');
    const score = (artistAndTitle ? 900 : 0) + (artist && artist === q ? 2000 : 0) + match*500 + coverage(title)*100
      + (title === q ? 600 : title.startsWith(q) ? 300 : title.includes(q) ? 100 : 0)
      + (parts.length > 1 ? coverage(artist,tokens(parts[0]))*180 + coverage(title,tokens(parts[1]))*350 : 0)
      + Math.log10(1+(row.plays || 0))*6*match + (row.source === 'YT' ? 120 : 0) - (decorativeArtist ? 180 : 0)
      - (raw ? 0 : (noisy ? 500 : 0) + (soft.some(extra) ? 300 : 0) + (title.includes('lyrics') ? 220 : 0));
    return { row, score, match, noisy };
  });
  const strong = scores.some(x => x.match >= .7);
  const relevant = scores.filter(x => words.length < 2 || x.match >= (strong ? .35 : .001));
  const clean = relevant.filter(x => !x.noisy);
  return (raw || !clean.length || (strong && !clean.some(x => x.match >= .7)) ? relevant : clean)
    .sort((a,b) => b.score-a.score).map(x => x.row);
}

export function link(text: string): Hit | undefined {
  const m = /^(?:https?:\/\/)?((?:(?:www|music|m)\.)?youtube\.com|youtu\.be|(?:(?:www|on|m)\.)?soundcloud\.com|open\.spotify\.com|audius\.co)(\/[^\s\\]+)$/i.exec(text);
  if (!m) return;
  const host = m[1].toLowerCase();
  const source = host.endsWith('soundcloud.com') ? 'SC' : host === 'open.spotify.com' ? 'Spotify' : host === 'audius.co' ? 'Audius' : 'YT';
  return { source, title: m[2].slice(1), artist: host, url: 'https://' + host + m[2] };
}

export const api = 'https://api.audius.co/v1/';
type Track = { id: string; title: string; user: {name: string}; permalink: string; duration: number;
  is_streamable: boolean; is_stream_gated: boolean; is_downloadable: boolean; is_download_gated: boolean;
  access?: {stream: boolean; download: boolean}; artwork?: {'150x150': string}; play_count: number; genre: string };
export function audio(t: Track): Hit {
  const playable = /^[a-zA-Z0-9]{3,24}$/.test(t.id) && t.is_streamable && !t.is_stream_gated && t.access?.stream && t.duration > 0;
  return { source:'Audius', title:t.title, artist:t.user.name, url:'https://audius.co'+t.permalink,
    id: playable ? 'LOCAL:audius-'+t.id : undefined, duration:t.duration*1000, genre:t.genre,
    downloads: !!playable && t.is_downloadable && !t.is_download_gated && !!t.access?.download,
    plays:t.play_count, cover:t.artwork?.['150x150']?.split('?')[0] };
}

export async function request(url: string, signal: AbortSignal) {
  const c = new AbortController();
  const stop = () => c.abort();
  if (signal.aborted) throw Error('Cancelled');
  signal.addEventListener('abort',stop);
  const timer = setTimeout(stop,9000);
  try {
    const res = await fetch(url,{signal:c.signal,headers:{'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'}});
    if (!res.ok) throw Error('HTTP '+res.status);
    return await res.text();
  } finally { clearTimeout(timer); signal.removeEventListener('abort',stop); }
}

export function pages(source: 'YT'|'SC', html: string): Hit[] {
  if (source === 'SC') return Array.from(html.matchAll(/<h2><a href="\/([\w-]+)\/([\w-]+)">([^<]+)<\/a>/g),
    ([,artist,slug,title]) => ({source,artist,title:title.replace(/&amp;/g,'&').replace(/&#39;/g,"'"),url:'https://soundcloud.com/'+artist+'/'+slug}));
  const json = html.split('var ytInitialData = ')[1]?.split('</script>')[0];
  const rows: Hit[] = [];
  if (json) JSON.parse(json.slice(0,json.lastIndexOf('}')+1),(key,value) => {
    if (key === 'videoRenderer' && /^[\w-]{11}$/.test(value.videoId) && value.title?.runs?.[0]?.text) {
      const duration = value.lengthText?.simpleText?.split(':').reduce((n:number,v:string)=>60*n+Number(v),0)*1000;
      rows.push({source,id:duration ? 'YT:'+value.videoId : undefined,duration,title:value.title.runs[0].text,artist:value.ownerText?.runs?.[0]?.text || '',
        url:'https://www.youtube.com/watch?v='+value.videoId});
    }
    return value;
  });
  return rows;
}

const cache = new Map<string,{time:number; rows:Hit[]}>();
export async function lookup(source:Source, query:string, signal:AbortSignal) {
  const key = source+':'+(link(query) ? query : query.toLowerCase());
  const old = cache.get(key);
  if (old && Date.now()-old.time < 300000) {
    cache.delete(key); cache.set(key,old); return old.rows;
  }
  const q = encodeURIComponent(query);
  const direct = link(query);
  const url = source === 'YT' ? 'https://www.youtube.com/results?search_query='+q :
    source === 'SC' ? 'https://soundcloud.com/search/sounds?q='+q :
    api+(direct ? 'resolve?url='+encodeURIComponent(direct.url) : 'tracks/search?limit=20&query='+q);
  const body = await request(url,signal);
  let rows: Hit[];
  if (source === 'Audius') {
    const data = JSON.parse(body).data;
    rows = (Array.isArray(data) ? data : [data]).filter(t => t?.user && t.title).map(audio);
  } else rows = pages(source,body);
  if (!rows.length && source !== 'Audius') throw Error('HTML');
  if (cache.size >= 80) cache.delete(cache.keys().next().value!);
  cache.set(key,{time:Date.now(),rows});
  return rows;
}

export function lrc(text:string) {
  const offset = Number(text.match(/\[offset:([+-]?\d+)\]/i)?.[1] || 0);
  return text.split(/\r?\n/).flatMap(line => Array.from(line.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g),
    ([,m,s]) => ({at:Math.max(0,Math.round((+m*60 + +s)*1000)-offset),text:line.replace(/\[[^\]]+\]/g,'').trim()})))
    .sort((a,b) => a.at-b.at);
}

export async function allowed(id:string,signal:AbortSignal) {
  const path = api+'tracks/'+id.slice('LOCAL:audius-'.length);
  const hit = audio(JSON.parse(await request(path,signal)).data);
  if (!hit.downloads || hit.id !== id) throw Error('Unavailable');
  return path+'/download';
}

// Preserve the original external action if the provider cannot describe this entity.
export async function describe(hit:Hit, signal:AbortSignal): Promise<Hit> {
  const endpoint = hit.source === 'SC' ? 'https://soundcloud.com/oembed' :
    hit.source === 'Spotify' ? 'https://open.spotify.com/oembed' : 'https://www.youtube.com/oembed';
  const data = JSON.parse(await request(endpoint+'?format=json&url='+encodeURIComponent(hit.url),signal));
  return { ...hit, title: typeof data.title === 'string' ? data.title : hit.title,
    artist: typeof data.author_name === 'string' ? data.author_name : hit.artist };
}

export function waveTracks(groups:Hit[][], similar:Hit[], seed?:string) {
  const mix:Hit[] = [];
  const seen = new Set([seed]);
  const add = (r?:Hit) => {
    if (r?.id && !seen.has(r.id)) { mix.push(r); seen.add(r.id); }
  };
  for (let i=0; i<Math.max(0,...groups.map(g => g.length)); i++) {
    for (const group of groups) {
      add(group[i]);
      if (mix.length%4 === 3) add(similar.find(x => x.id && !seen.has(x.id)));
    }
  }
  return mix;
}
