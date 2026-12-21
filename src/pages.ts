import type { Hit } from './online';

export type Cursor = { kind:'search'|'browse'; token:string } | {kind:'sc';offset:number};
export type Page = { rows:Hit[]; next?:Cursor; artist?:string };

export function appendRows(previous:Hit[], incoming:Hit[]) {
  const seen = new Set(previous.map(row=>row.id || row.url));
  return previous.concat(incoming.filter(row=>{
    const key = row.id || row.url;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }));
}

// Both initial shelves and continuation responses contain responsive rows.
export function musicPage(text:string, kind:'search'|'browse'):Page {
  const rows:Hit[] = [];
  let artist:string|undefined, token:string|undefined;
  JSON.parse(text,(key,row)=>{
    if (key==='musicImmersiveHeaderRenderer' || key==='musicVisualHeaderRenderer')
      artist = row?.title?.runs?.[0]?.text;
    if (key==='nextContinuationData' || key==='continuationCommand') {
      const value = row?.continuation || row?.token;
      if (!token && typeof value==='string') token = value;
    }
    if (key!=='musicResponsiveListItemRenderer' || !row) return row;
    const id = row.playlistItemData?.videoId || row.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId;
    const runs = (index:number)=>row.flexColumns?.[index]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs;
    const title = runs(0)?.[0]?.text;
    const detail = runs(1);
    const clock = row.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text?.runs?.[0]?.text ||
      detail?.find((r:{text:string})=>/^\d+(:\d\d){1,2}$/.test(r.text))?.text;
    if (!id || !/^[\w-]{11}$/.test(id) || !title || (!clock && kind==='search')) return row;
    const duration = clock?.split(':').reduce((n:number,v:string)=>60*n+Number(v),0)*1000 || 1;
    const channel = detail?.[0]?.navigationEndpoint?.browseEndpoint?.browseId;
    const artistUrl = /^UC[\w-]+$/.test(channel || '') ? 'https://music.youtube.com/channel/'+channel : undefined;
    rows.push({id:'YT:'+id,source:'YT',title,artist:detail?.[0]?.text || '',artistUrl,duration,
      url:'https://music.youtube.com/watch?v='+id,
      cover:row.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails?.at(-1)?.url ||
        'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg'});
    return row;
  });
  return {rows:appendRows([],rows),artist,next:token ? {kind,token} : undefined};
}
