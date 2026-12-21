import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useOtofy, positionStore } from './context';
import { lrc, request } from './online';
import { Label, Primary } from './ui';

export function Lyrics({id}:{id:string}) {
  const {songs,prefs,t,send} = useOtofy();
  const [lines,set] = useState<ReturnType<typeof lrc>>([]);
  const [message,show] = useState('');
  const [manual,pause] = useState(false);
  const scope = useRef<AbortController|null>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const {position} = useSyncExternalStore(positionStore.subscribe,positionStore.get);
  let current = -1;
  for (let i=0; i<lines.length && lines[i].at<=position; i++) {
    if (lines[i].at >= 0) current = i;
  }
  const offsets = useRef<number[]>([]);
  const ru = prefs.language === 'ru';
  useEffect(() => () => scope.current?.abort(),[]);
  useEffect(() => {
    if (!manual && current >= 0) scroll.current?.scrollTo({y:Math.max(0,(offsets.current[current] ?? current*64)-96)});
  },[current,manual]);
  async function load() {
    scope.current?.abort();
    if (lines.length) { set([]); return; }
    const c = scope.current = new AbortController();
    const song = songs[id];
    show('LRCLIB …');
    try {
      const url = 'https://lrclib.net/api/search?track_name='+encodeURIComponent(song.title)+'&artist_name='+encodeURIComponent(song.artist);
      const data: {duration:number;syncedLyrics?:string;plainLyrics?:string}[] = JSON.parse(await request(url,c.signal));
      const match = data.find(r => r.syncedLyrics && Math.abs(r.duration-song.duration/1000)<5) || data[0];
      if (c.signal.aborted) return;
      const timed = lrc(match && Math.abs(match.duration-song.duration/1000)<5 ? match.syncedLyrics || '' : '');
      const rows = timed.length ? timed : (match?.plainLyrics || '').split('\n').filter(Boolean).map(text => ({text,at:-1}));
      offsets.current = [];
      set(rows); pause(false); show(rows.length?'':t.noResults);
    } catch { if (!c.signal.aborted) show(t.retry); }
  }
  return <View style={{gap:8}}>
    <Primary icon="musical-notes" press={load} label={lines.length?t.back:message || (ru?'Текст · LRCLIB':'Lyrics · LRCLIB')} />
    {!!lines.length && <ScrollView nestedScrollEnabled ref={scroll} style={{height:256}} onScrollBeginDrag={() => pause(true)}>
      {lines.map(({at,text},i) => <Pressable key={i} onLayout={e=>{ offsets.current[i] = e.nativeEvent.layout.y; }} style={{minHeight:64,justifyContent:'center'}}
        disabled={at<0} onPress={() => { send('seek',at); pause(false); }}>
        <Label muted={at>=0 && current!==i} weight={current===i?'bold':'regular'}>{text}</Label>
      </Pressable>)}
    </ScrollView>}
    {manual && current>=0 && <Primary press={() => pause(false)} label={ru?'К текущей строке':'Current line'} />}
  </View>;
}
