import { router } from 'expo-router';
import { playlistUrl } from './external';
import { appendRows, type Cursor } from './pages';
import { searchArtists, searchPage, searchSource } from './catalogs';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, View } from 'react-native';
import { useOtofy } from './context';
import { describe, waveTracks, link, rank, type Hit, type Source } from './online';
import { Button, Icon, Label, Primary, s } from './ui';
import { type WaveStep } from './WaveGeneratingModal';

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

type ArtistCardInfo = { name: string; avatarUrl?: string; url: string; source: 'YT' | 'SC' };
type Result = {key:string;rows:Hit[];errors:string[];loading:boolean;next?:Partial<Record<Source,Cursor>>;artist?:string;artistCard?:ArtistCardInfo};
export function Online({query,change}:{query:string;change:(q:string)=>void}) {
  const { colors,t,prefs,playOnline,remember,setMenu,download,job,songs } = useOtofy();
  const ru = prefs.language === 'ru';
  const [mode,modeTo] = useState<Source|'All'|'Local'>('All');
  const [raw,setRaw] = useState(false);
  const [retry,again] = useState(0);
  const [result,set] = useState<Result>();
  const [resolving,setResolving] = useState<string | null>(null);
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
      let ytArtistCard:ArtistCardInfo|undefined;
      let pending = selected.length;
      const errors:string[] = [], items:Hit[] = [];
      const resolveArtistCard = (ranked: Hit[]): ArtistCardInfo | undefined => {
        if (mode !== 'SC' && ytArtistCard) return ytArtistCard;
        const scCandidates = ranked.filter(r => r.source === 'SC' && r.artist && r.artistUrl);
        if (scCandidates.length) {
          const qLower = query.toLowerCase().trim();
          const best = scCandidates.find(r => r.artist.toLowerCase().includes(qLower) || qLower.includes(r.artist.toLowerCase())) || scCandidates[0];
          return { name: best.artist, avatarUrl: best.cover, url: best.artistUrl!, source: 'SC' };
        }
        return ytArtistCard;
      };
      const artistPromise = !direct && mode !== 'SC'
        ? searchArtists(query, c.signal, 200).then(hits => {
            const qLower = query.toLowerCase().trim();
            const best = hits.find(h => h.name.toLowerCase() === qLower) || hits[0];
            if (best) {
              ytArtistCard = {
                name: best.name,
                avatarUrl: best.avatarUrl,
                url: best.channelId ? 'https://music.youtube.com/channel/' + best.channelId : best.name,
                source: 'YT',
              };
            }
          }).catch(() => {})
        : Promise.resolve();
      await Promise.all([artistPromise, ...selected.map(async source => {
        try {
          const page = await searchPage(source,query,c.signal,raw);
          items.push(...page.rows);
          next[source] = page.next;
          artist ||= page.artist;
        } catch (e) { errors.push(source+' · '+(e instanceof Error ? e.message : t.failure)); }
        if (c.signal.aborted) return;
        const rows = direct ? (items.length ? items : [direct]) : rank(query,items,raw);
        set({key,rows,next:{...next},artist,artistCard:resolveArtistCard(rows),errors:[...errors],loading:--pending > 0});
      })]);
      if (!c.signal.aborted) {
        const rows = direct ? (items.length ? items : [direct]) : rank(query,items,raw);
        set({key,rows,next:{...next},artist,artistCard:resolveArtistCard(rows),errors:[...errors],loading:false});
      }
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
  const playable = rows.filter(r => r.id);
  const files = playable.filter(r => (r.source==='YT' || r.source==='SC' || r.downloads) && !songs[r.id!]?.audioId);
  return <View style={{gap:6}}>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingVertical: 6 }}>
      {(['Local','All',...sources,raw?'Raw':'Clean'] as const).map(x => {
        const active = x === mode || (x === 'Raw' && raw);
        return <Pressable key={x} onPress={() => x === 'Clean' || x === 'Raw' ? setRaw(!raw) : modeTo(x)}
          style={[s.center, {
            minHeight: 38,
            paddingHorizontal: 14,
            borderRadius: 999,
            backgroundColor: active ? colors.primary : colors.chip,
            borderWidth: 1,
            borderColor: active ? colors.primary : colors.border,
          }]}>
          <Label size={13} weight="bold" style={{ color: active ? colors.onPrimary : colors.ink }}>
            {x === 'Local' ? t.local : x === 'All' ? t.all : x === 'YT' ? 'YT Music' : x}
          </Label>
        </Pressable>;
      })}
    </ScrollView>
    {active && (!current || current.loading) && <ActivityIndicator color={colors.ink} />}
    {!!current?.errors.length && <View style={s.space}><Label muted style={s.grow}>{current.errors.join(' · ')}</Label>
      <Button name="refresh" label={t.retry} press={() => again(n => n+1)} /></View>}
    {(playlistUrl(query)||link(query)?.source==='Spotify'&&query.includes('/track/'))&&
      <Primary icon="sync-outline" label={t.external} press={()=>router.push({pathname:'/external',params:{url:query}})}/>}
    {current?.artist && <Label weight="heavy" size={22}>{current.artist}</Label>}
    {!link(query) && current?.artistCard && (
      <Pressable
        accessibilityRole="button"
        onPress={() => change(current.artistCard!.url)}
        style={({ pressed }) => [
          s.row,
          {
            backgroundColor: colors.panel,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: 18,
            padding: 12,
            gap: 12,
            marginVertical: 4,
            opacity: pressed ? 0.72 : 1,
          },
        ]}
      >
        {current.artistCard.avatarUrl ? (
          <Image source={{ uri: current.artistCard.avatarUrl }} style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: colors.primary }} />
        ) : (
          <View style={[s.center, { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.primary }]}>
            <Icon name="person" size={24} color={colors.onPrimary} />
          </View>
        )}
        <View style={s.grow}>
          <Label weight="heavy" size={16} numberOfLines={1}>{current.artistCard.name}</Label>
          <Label muted size={12}>
            {current.artistCard.source === 'SC'
              ? (ru ? 'Исполнитель · SoundCloud' : 'Artist · SoundCloud')
              : (ru ? 'Исполнитель · YouTube Music' : 'Artist · YouTube Music')}
          </Label>
        </View>
        <Icon name="chevron-forward" size={18} color={colors.dim} />
      </Pressable>
    )}
    {rows.slice(0,limit).map((r,i) => {
      const busyRow = resolving === r.url + i;
      async function playRow() {
        if (r.id) {
          playOnline(playable, Math.max(0, playable.indexOf(r)));
          return;
        }
        // Track has no direct playable ID (e.g. SoundCloud Go+/preview or Spotify link) -> resolve inside app via YT Music!
        if (resolving) return;
        setResolving(r.url + i);
        const c = new AbortController();
        try {
          const q = [r.artist, r.title].filter(Boolean).join(' ');
          const ytHits = await searchSource('YT', q, c.signal, false).catch(() => []);
          const best = rank(q, ytHits, false).find(h => h.id);
          if (best) {
            playOnline([best], 0);
          } else {
            Alert.alert(r.title, ru ? 'Трек недоступен для воспроизведения.' : 'This track is not available for streaming.');
          }
        } finally {
          setResolving(null);
        }
      }
      return <View key={r.url+i} style={[s.row,{gap:8,minHeight:62}]}>
        <Pressable style={({pressed})=>[s.row,s.grow,{gap:12,minHeight:60,opacity:pressed?0.6:1}]} onPress={() => void playRow()}>
          {r.cover ? <Image source={{uri:r.cover}} style={{width:46,height:46,borderRadius:9}} /> :
            <View style={[s.center,{width:46,height:46,borderRadius:9,backgroundColor:colors.chip,borderWidth:1,borderColor:colors.border}]}>
              <Icon name="musical-notes" size={20} color={colors.muted}/>
            </View>}
          <View style={s.grow}>
            <Label weight="bold" size={14} numberOfLines={1}>{r.title}</Label>
            <Label muted size={12} numberOfLines={1}>{r.source} · {r.artist}</Label>
          </View>
          {busyRow && <ActivityIndicator size="small" color={colors.ink} />}
        </Pressable>
        {files.includes(r) && !job && <Button name="download-outline" label={t.downloads} press={() => download([r])} />}
        {r.id && <Button name="ellipsis-horizontal" label={t.more+', '+r.title} press={() => {
          try { const { ids } = remember([r]); if (ids[0]) setMenu(ids[0]); } catch { Alert.alert(t.storage); }
        }} />}
      </View>;
    })}
    {rows.length>limit ? <Primary label={ru?'Показать ещё':'Show more'} press={()=>show(n=>n+40)} /> :
      !current?.loading && sources.map(source=>current?.next?.[source] ?
        <Primary key={source} label={(ru?'Ещё · ':'More · ')+source} press={()=>more(source)} /> : null)}
    {current && !current.loading && !rows.length && <Label muted>{t.noResults}</Label>}
    {active && <Label size={14} weight="bold">{ru?'На устройстве':'On device'}</Label>}
  </View>;
}

const FOREIGN_SCRIPT_RE = /[\u0600-\u06FF\u0900-\u097F\u0980-\u09FF\u0A00-\u0D7F\u0E00-\u0E7F\u0E80-\u0EFF\u1000-\u109F\u1780-\u17FF]/;
const NON_ARTIST_RE = /(:\s*official\b|\bofficial\s*channel\b|\breaction\b|\btutorial\b|\bkaraoke\b|\bfull\s*episode\b|\bpodcast\b|\bfull\s*album\b|\bhour\s*loop\b)/i;

export function useWave(seed?:string) {
  const { songs,playOnline,prefs,setPrefs,t } = useOtofy();
  const [busy,setBusy] = useState(false);
  const [showModal,setShowModal] = useState(false);
  const [step,setStep] = useState<WaveStep>('analyzing');
  const [progress,setProgress] = useState(15);
  const ref = useRef<AbortController|null>(null);
  const remixCount = useRef(0);
  useEffect(() => () => ref.current?.abort(),[]);
  const seedArtist = seed ? songs[seed]?.artist?.trim() : '';
  const artists = seed ? (seedArtist ? [seedArtist] : []) : (prefs.waveArtists ?? []);
  const ru = prefs.language === 'ru';

  async function start(remix = false, overrideArtists?: string[], withModal?: boolean) {
    if (busy) {
      ref.current?.abort();
      setBusy(false);
      setShowModal(false);
      return;
    }
    const targetArtists = overrideArtists ?? artists;
    if (!targetArtists.length) {
      Alert.alert(t.wave, ru ? 'Сначала выберите любимых артистов.' : 'Choose your favorite artists first.');
      return;
    }
    const artistsKey = [...targetArtists].sort().join('|');
    // Desktop parity: clicking Listen plays cached wave immediately WITHOUT showing WaveGeneratingModal
    if (!seed && !remix && prefs.waveCache && prefs.waveCache.artistsKey === artistsKey && prefs.waveCache.tracks.length > 0) {
      playOnline(prefs.waveCache.tracks, 0);
      return;
    }

    const displayModal = withModal ?? (remix && !seed);
    const c = ref.current = new AbortController();
    setBusy(true);
    setShowModal(displayModal);
    setStep('analyzing');
    setProgress(16);
    const attempt = remix ? ++remixCount.current : remixCount.current;
    const seedForeign = targetArtists.some(a => FOREIGN_SCRIPT_RE.test(a));
    const isClean = (r: Hit) => {
      if (!r.id || !r.title || !r.artist) return false;
      if (NON_ARTIST_RE.test(r.title) || NON_ARTIST_RE.test(r.artist)) return false;
      if (r.duration && (r.duration < 45_000 || r.duration > 10 * 60_000)) return false;
      if (!seedForeign && (FOREIGN_SCRIPT_RE.test(r.title) || FOREIGN_SCRIPT_RE.test(r.artist))) return false;
      return true;
    };
    try {
      const suffixes = ['', ' top songs', ' essential tracks', ' official audio', ' best songs'];
      const suffix = remix ? suffixes[(attempt % (suffixes.length - 1)) + 1] : '';
      const orderedArtists = remix
        ? [...targetArtists].sort(() => Math.random() - 0.5)
        : targetArtists;
      const groups = await Promise.all(orderedArtists.slice(0, 8).map(async a => {
        const q = (a + suffix).trim();
        const page = await searchPage(seed?.startsWith('SC:') ? 'SC' : 'YT', q, c.signal, false, undefined, remix).catch(() => null);
        const hits = page?.rows ?? [];
        const lowerA = a.toLowerCase();
        const clean = rank(a, hits, false).filter(r => {
          if (r.id === seed || !isClean(r)) return false;
          const ra = r.artist.toLowerCase();
          const rt = r.title.toLowerCase();
          return ra.includes(lowerA) || lowerA.includes(ra) || rt.includes(lowerA);
        });
        if (remix && clean.length > 3) {
          for (let i = clean.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [clean[i], clean[j]] = [clean[j], clean[i]];
          }
        }
        return clean;
      }));
      if (c.signal.aborted) return;
      setStep('matching');
      setProgress(62);
      const rawMix = waveTracks(groups, [], seed);
      if (rawMix.length) {
        setStep('flow');
        setProgress(86);
        const spaced: Hit[] = [];
        const pool = [...rawMix];
        while (pool.length) {
          const lastArtist = spaced.at(-1)?.artist.toLowerCase();
          const idx = pool.findIndex(x => x.artist.toLowerCase() !== lastArtist);
          spaced.push(pool.splice(idx >= 0 ? idx : 0, 1)[0]);
        }
        if (!seed) {
          const cachedTracks = spaced.slice(0, 40).map(r => ({
            id: r.id!,
            source: (r.source === 'SC' ? 'SC' : r.source === 'Audius' ? 'Audius' : 'YT') as 'YT' | 'SC' | 'Audius',
            title: r.title,
            artist: r.artist,
            url: r.url,
            duration: r.duration,
            cover: r.cover,
          }));
          setPrefs(p => ({ ...p, waveCache: { artistsKey, tracks: cachedTracks } }));
        }
        setStep('done');
        setProgress(100);
        if (displayModal) await new Promise(res => setTimeout(res, 420));
        if (c.signal.aborted) return;
        playOnline(spaced);
      } else {
        Alert.alert(t.wave, t.noResults);
      }
    } finally {
      if (ref.current === c) {
        setBusy(false);
        setShowModal(false);
      }
    }
  }
  return {start,busy,showModal,step,progress,ids: [] as string[],artists};
}
