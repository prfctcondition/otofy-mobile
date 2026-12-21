import { searchSource } from './catalogs';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Linking, Pressable, ScrollView, View } from 'react-native';
import { useOtofy } from './context';
import { describe, waveTracks, link, rank, type Hit, type Source } from './online';
import { Button, Icon, Label, Primary, s } from './ui';

function open(url:string) {
  Linking.openURL(url).catch(() => Alert.alert(url));
}
const sources: Source[] = ['YT','SC'];
export function Online({query}:{query:string}) {
  const { colors,t,prefs,playOnline,download,job,paused,pauseJob,cancelJob,songs } = useOtofy();
  const ru = prefs.language === 'ru';
  const [mode,modeTo] = useState<Source|'All'|'Local'>('All');
  const [raw,setRaw] = useState(false);
  const [retry,again] = useState(0);
  const [result,set] = useState<{key:string; rows:Hit[]; errors:string[]; loading:boolean}>();
  const key = JSON.stringify([mode,query,raw,retry]);
  const active = mode !== 'Local' && query.length >= 2 && query.length <= 512;
  useEffect(() => {
    if (!active) return;
    const c = new AbortController();
    const timer = setTimeout(async () => {
      const direct = link(query);
      if (direct && direct.source === 'Spotify') {
        set({key,rows:[direct],errors:[],loading:true});
        const hit = await describe(direct,c.signal).catch(() => direct);
        if (!c.signal.aborted) set({key,rows:[hit],errors:[],loading:false});
        return;
      }
      const selected: Source[] = direct ? [direct.source as Source] : mode === 'All' ? sources : [mode];
      let pending = selected.length;
      const errors:string[] = [], items:Hit[] = [];
      await Promise.all(selected.map(async source => {
        try {
          items.push(...await searchSource(source,query,c.signal,raw));
        } catch (e) { errors.push(source+' · '+(e instanceof Error ? e.message : t.failure)); }
        if (c.signal.aborted) return;
        const rows = direct ? (items.length ? items : [direct]) : rank(query,items,raw);
        set({key,rows,errors:[...errors],loading:--pending > 0});
      }));
    },400);
    return () => { clearTimeout(timer); c.abort(); };
  },[active,mode,query,raw,key,t.failure]);
  const current = active && result?.key === key ? result : undefined;
  const rows = current?.rows || [];
  const playable = rows.filter(r => r.id);
  const files = playable.filter(r => r.downloads && !songs[r.id!]?.audioId);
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
    {job && <View style={s.space}><Label style={s.grow}>{job}</Label>
      <Button name={paused?'play':'pause'} label={paused?t.resume:t.pause} press={pauseJob} />
      <Button name="close" label={t.cancel} press={cancelJob} /></View>}
    {paused && <Label muted>{ru?'Пауза после текущего файла':'Paused after current file'}</Label>}
    {!job && files.length > 1 && <Primary icon="download-outline" label={t.downloads+' · '+files.length} press={() => download(files)} />}
    {rows.map((r,i) => <View key={r.url+i} style={[s.row,{gap:8,minHeight:60}]}>
      <Pressable style={[s.row,s.grow,{gap:12}]} onPress={() => r.id ? playOnline(playable,playable.indexOf(r)) : open(r.url)}>
        {r.cover ? <Image source={{uri:r.cover}} style={{width:44,height:44,borderRadius:8}} /> :
          <Icon name={r.id?'play-circle':'open-outline'} />}
        <View style={s.grow}><Label weight="bold" numberOfLines={1}>{r.title}</Label>
          <Label muted size={13} numberOfLines={1}>{r.source} · {r.artist}</Label></View>
      </Pressable>
      {files.includes(r) && !job && <Button name="download-outline" label={t.downloads} press={() => download([r])} />}
      {r.id && <Button name="open-outline" label={r.source} press={() => open(r.url)} />}
    </View>)}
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
  const artists = !seed && prefs.waveArtists?.length ? prefs.waveArtists : automatic;
  const ru = prefs.language === 'ru';
  async function start(remix=false) {
    if (busy) { ref.current?.abort(); return; }
    if (!artists.length && !seed) { edit(remix?'mix':'set',0,['dawn','dusk']); return; }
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

export function Wave({seed}:{seed:string}) {
  const {t,prefs} = useOtofy();
  const {start,busy} = useWave(seed);
  return <Primary icon={busy?'close':'radio'} label={busy?t.cancel:prefs.language==='ru'?'Радио трека':'Track radio'} press={()=>start()} />;
}
