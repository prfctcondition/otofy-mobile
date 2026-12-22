import { router } from 'expo-router';
import { playlistUrl } from './external';
import { appendRows, type Cursor } from './pages';
import { searchPage, searchSource } from './catalogs';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Linking, Pressable, ScrollView, View } from 'react-native';
import { useOtofy } from './context';
import { describe, waveTracks, link, rank, type Hit, type Source } from './online';
import { Button, Icon, Label, Primary, s } from './ui';

function open(url:string) {
  Linking.openURL(url).catch(() => Alert.alert(url));
}
const sources: Source[] = ['YT','SC'];
export function DownloadStatus() {
  const {job,paused,pauseJob,cancelJob,t,prefs} = useOtofy();
  if (!job) return null;
  return <View>
    <View style={s.space}><Label style={s.grow}>{job}</Label>
      <Button name={paused?'play':'pause'} label={paused?t.resume:t.pause} press={pauseJob} />
      <Button name="close" label={t.cancel} press={cancelJob} /></View>
    {paused && <Label muted>{prefs.language==='ru'?'Пауза после текущего файла':'Paused after current file'}</Label>}
  </View>;
}

type Result = {key:string;rows:Hit[];errors:string[];loading:boolean;next?:Partial<Record<Source,Cursor>>;artist?:string};
export function Online({query,change}:{query:string;change:(q:string)=>void}) {
  const { colors,t,prefs,playOnline,download,job,songs } = useOtofy();
  const ru = prefs.language === 'ru';
  const [mode,modeTo] = useState<Source|'All'|'Local'>('All');
  const [raw,setRaw] = useState(false);
  const [retry,again] = useState(0);
  const [result,set] = useState<Result>();
  const request = useRef<AbortController|null>(null);
  const [limit,show] = useState(40);
  const key = JSON.stringify([mode,query,raw,retry]);
  const active = mode !== 'Local' && query.length >= 2 && query.length <= 512;
  useEffect(() => {
    if (!active) return;
    const c = request.current = new AbortController();
    const timer = setTimeout(async () => {
      show(40);
      const direct = link(query);
      if (direct && direct.source === 'Spotify') {
        set({key,rows:[direct],errors:[],loading:true});
        const hit = await describe(direct,c.signal).catch(() => direct);
        if (!c.signal.aborted) set({key,rows:[hit],errors:[],loading:false});
        return;
      }
      const selected: Source[] = direct ? [direct.source as Source] : mode === 'All' ? sources : [mode];
      const next:Partial<Record<Source,Cursor>> = {};
      let artist:string|undefined;
      let pending = selected.length;
      const errors:string[] = [], items:Hit[] = [];
      await Promise.all(selected.map(async source => {
        try {
          const page = await searchPage(source,query,c.signal,raw);
          items.push(...page.rows);
          next[source] = page.next;
          artist ||= page.artist;
        } catch (e) { errors.push(source+' · '+(e instanceof Error ? e.message : t.failure)); }
        if (c.signal.aborted) return;
        const rows = direct ? (items.length ? items : [direct]) : rank(query,items,raw);
        set({key,rows,next:{...next},artist,errors:[...errors],loading:--pending > 0});
      }));
    },400);
    return () => { clearTimeout(timer); c.abort(); };
  },[active,mode,query,raw,key,t.failure]);
  const current = active && result?.key === key ? result : undefined;
  const rows = current?.rows || [];
  async function more(source:Source) {
    const cursor = current?.next?.[source], c = request.current;
    if (!current || !cursor || current.loading || !c || c.signal.aborted) return;
    set({...current,loading:true});
    try {
      const page = await searchPage(source,query,c.signal,raw,cursor);
      if (c.signal.aborted) return;
      const incoming = link(query) ? page.rows : rank(query,page.rows,raw);
      const merged = appendRows(rows,incoming);
      const repeated = JSON.stringify(cursor)===JSON.stringify(page.next);
      set({...current,rows:merged,next:{...current.next,[source]:repeated?undefined:page.next},loading:false});
      show(n=>n+40);
    } catch {
      if (!c.signal.aborted) { set({...current,loading:false}); Alert.alert(source,t.retry); }
    }
  }
  const artists = [...new Map(rows.filter(r=>r.artist && r.artistUrl && link(r.artistUrl)?.source===r.source)
    .map(r=>[r.artistUrl,r])).values()].slice(0,5);
  const playable = rows.filter(r => r.id);
  const files = playable.filter(r => (r.source==='YT' || r.source==='SC' || r.downloads) && !songs[r.id!]?.audioId);
  return <View style={{gap:6}}>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      {(['Local','All',...sources,raw?'Raw':'Clean'] as const).map(x =>
        <Pressable key={x} onPress={() => x === 'Clean' || x === 'Raw' ? setRaw(!raw) : modeTo(x)}
          style={[s.center,{minHeight:48,paddingHorizontal:10,borderBottomWidth:2,borderColor:x===mode?colors.ink:'transparent'}]}>
          <Label size={14} muted={mode!==x} weight="bold">{x==='Local'?t.local:x==='All'?t.all:x==='YT'?'YT Music':x}</Label>
        </Pressable>)}
    </ScrollView>
    {active && (!current || current.loading) && <ActivityIndicator color={colors.ink} />}
    {!!current?.errors.length && <View style={s.space}><Label muted style={s.grow}>{current.errors.join(' · ')}</Label>
      <Button name="refresh" label={t.retry} press={() => again(n => n+1)} /></View>}
    {(playlistUrl(query)||link(query)?.source==='Spotify'&&query.includes('/track/'))&&
      <Primary icon="sync-outline" label={t.external} press={()=>router.push({pathname:'/external',params:{url:query}})}/>}
    {current?.artist && <Label weight="heavy" size={22}>{current.artist}</Label>}
    {!link(query) && !!artists.length && <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      {artists.map(r=><Pressable key={r.artistUrl} onPress={()=>change(r.artistUrl!)}
        style={[s.row,{backgroundColor:colors.raised,borderRadius:24,paddingHorizontal:14,minHeight:48,gap:8,marginRight:8}]}>
        <Icon name="person-outline"/><Label weight="bold" numberOfLines={1}>{r.artist}</Label>
        <Label muted size={12}>{r.source}</Label>
      </Pressable>)}
    </ScrollView>}
    {!job && files.length > 1 && <Primary icon="download-outline" label={t.downloads+' · '+files.length} press={() => download(files)} />}
    {rows.slice(0,limit).map((r,i) => <View key={r.url+i} style={[s.row,{gap:8,minHeight:60}]}>
      <Pressable style={[s.row,s.grow,{gap:12}]} onPress={() => r.id ? playOnline(playable,playable.indexOf(r)) : open(r.url)}>
        {r.cover ? <Image source={{uri:r.cover}} style={{width:44,height:44,borderRadius:8}} /> :
          <Icon name={r.id?'play-circle':'open-outline'} />}
        <View style={s.grow}><Label weight="bold" numberOfLines={1}>{r.title}</Label>
          <Label muted size={13} numberOfLines={1}>{r.source} · {r.artist}</Label></View>
      </Pressable>
      {files.includes(r) && !job && <Button name="download-outline" label={t.downloads} press={() => download([r])} />}
      {r.id && <Button name="open-outline" label={r.source} press={() => open(r.url)} />}
    </View>)}
    {rows.length>limit ? <Primary label={ru?'Показать ещё':'Show more'} press={()=>show(n=>n+40)} /> :
      !current?.loading && sources.map(source=>current?.next?.[source] ?
        <Primary key={source} label={(ru?'Ещё · ':'More · ')+source} press={()=>more(source)} /> : null)}
    {current && !current.loading && !rows.length && <Label muted>{t.noResults}</Label>}
    {active && <Label size={14} weight="bold">{ru?'На устройстве':'On device'}</Label>}
  </View>;
}

export function useWave(seed?:string) {
  const { liked,history,songs,playOnline,prefs,t,edit } = useOtofy();
  const [busy,setBusy] = useState(false);
  const ref = useRef<AbortController|null>(null);
  useEffect(() => () => ref.current?.abort(),[]);
  const ids = seed ? [seed] : [...new Set([...liked,...history])].filter(id => songs[id]?.added);
  const automatic = [...new Set(ids.map(id=>songs[id]?.artist).filter(Boolean))].slice(0,4);
  const artists = !seed && prefs.waveArtists?.length ? prefs.waveArtists :
    automatic.length || seed ? automatic : ['The xx','Flume','ODESZA'];
  const ru = prefs.language === 'ru';
  async function start(remix=false) {
    if (busy) { ref.current?.abort(); return; }
    if (!artists.length) {
      Alert.alert(t.wave,ru?'Добавьте треки с исполнителями в избранное':'Like tracks with artists first');
      return;
    }
    const c = ref.current = new AbortController();
    setBusy(true);
    try {
      const groups = await Promise.all(artists.map(async a => rank(a,await searchSource(seed?.startsWith('SC:') ? 'SC' : 'YT',a,c.signal).catch(() => []),false)
        .filter(r => r.id && r.id !== seed)));
      const genre = groups.find(g => g.length)?.[0].genre || artists[0];
      const similar = genre ? await searchSource('SC',genre,c.signal).catch(() => []) : [];
      const mix = waveTracks(groups,similar,seed);
      if (c.signal.aborted) return;
      if (mix.length) {
        if (remix) for (let i=mix.length-1;i>0;i--) {
          const j=Math.floor(Math.random()*(i+1));
          [mix[i],mix[j]]=[mix[j],mix[i]];
        }
        playOnline(mix);
      }
      else {
        const saved = ids.filter(id => songs[id]?.uri && /^(file|asset):/.test(songs[id].uri));
        if (saved.length) edit('mix',0,saved);
        else Alert.alert(t.wave,t.noResults);
      }
    } finally { if (ref.current === c) setBusy(false); }
  }
  return {start,busy,ids,artists};
}
