import type {Hit} from './online';

export type Seed={title:string;artist:string};
export function spotifyExport(text:string):{name:string;tracks:Seed[]}[] {
  const data=JSON.parse(text.replace(/^\uFEFF/,''));
  const playlists=data?.playlists??(data?.tracks?[{name:'Spotify',items:data.tracks}]:[]);
  if(!Array.isArray(playlists)||playlists.length>500)throw Error();
  return playlists.map(p=>{
    if(!Array.isArray(p?.items))throw Error();
    const tracks:Seed[]=[];
    for(const entry of p.items){
      const row=entry?.track && typeof entry.track==='object'?entry.track:entry;
      const title=row?.trackName??row?.track,artist=row?.artistName??row?.artist;
      if(typeof title==='string' && typeof artist==='string' && title.trim() && title.length<=512 && artist.length<=512)
        tracks.push({title:title.trim(),artist:artist.trim()});
    }
    return {name:String(p.name||'Spotify').slice(0,128),tracks};
  }).filter(p=>p.tracks.length);
}

export function playlistUrl(url:string) {
  const yt=/^(?:https?:\/\/)?(?:(?:www|music|m)\.)?youtube\.com\/playlist\?(?:[^#]*&)?list=([\w-]{4,128})(?:&[^#]*)?$/.exec(url);
  if(yt)return 'https://music.youtube.com/playlist?list='+yt[1];
  const sc=/^(?:https?:\/\/)?(?:www\.)?soundcloud\.com\/([\w-]+\/sets\/[\w-]+)\/?(?:\?.*)?$/.exec(url);
  if(sc)return 'https://soundcloud.com/'+sc[1];
}

// Three-way merge for a linked public playlist. Never discard local-only entries.
export function reconcile(base:string[],local:string[],remote:string[]){
  const before=new Set(base),now=new Set(remote),here=new Set(local);
  const added=remote.filter(id=>!before.has(id)&&!here.has(id));
  const removed=local.filter(id=>before.has(id)&&!now.has(id));
  const hidden=remote.filter(id=>before.has(id)&&!here.has(id));
  const conflict=JSON.stringify(base)!==JSON.stringify(local);
  const merged=conflict?[...local.filter(id=>!before.has(id)||now.has(id)),...added]:remote;
  return {added,removed,hidden,conflict,merged};
}

export function uniqueHits(rows:Hit[]) {
  const seen=new Set<string>();
  return rows.filter(r=>{
    if(!r.id || !r.duration || !/^(?:YT:[\w-]{11}|SC:\d{1,18})$/.test(r.id) || seen.has(r.id))return false;
    seen.add(r.id);
    return true;
  });
}
