import { DownloadBatch, downloadQueue } from './downloads';
import { useCloud } from './cloud';
import { useConnect } from './connect';
import { getDocumentAsync } from 'expo-document-picker';
import * as files from 'expo-file-system/legacy';
import { allowed, type Hit } from './online';
import * as db from './library';
import { indexCatalog } from './search';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { Alert, useColorScheme } from 'react-native';
import player, { type Action, type Entry, type Edit, type PlaybackState } from '../modules/otofy-player';
import { copy } from './copy';


const dark = {
  dark: true,
  bg: '#000000',
  ink: '#ffffff',
  muted: 'rgba(255,255,255,0.62)',
  dim: 'rgba(255,255,255,0.40)',
  primary: '#ffffff',
  onPrimary: '#000000',
  panel: '#0d0d0d',
  subtle: '#0a0a0a',
  raised: '#151515',
  sheet: '#0e0e0e',
  border: 'rgba(255,255,255,0.09)',
  borderStrong: 'rgba(255,255,255,0.16)',
  rail: 'rgba(255,255,255,0.16)',
  chip: '#161616',
  accent: '#ffffff',
};
const light = {
  dark: false,
  bg: '#eef2f7',
  ink: '#1c3061',
  muted: '#4b5b7a',
  dim: '#6b7a99',
  primary: '#1c3061',
  onPrimary: '#ffffff',
  panel: 'rgba(255,255,255,0.88)',
  subtle: 'rgba(255,255,255,0.74)',
  raised: 'rgba(255,255,255,0.96)',
  sheet: '#f8faff',
  border: 'rgba(28,48,97,0.10)',
  borderStrong: '#ffffff',
  rail: 'rgba(28,48,97,0.15)',
  chip: 'rgba(255,255,255,0.90)',
  accent: '#1c3061',
};

type Menu = string | { ids: string[]; list?: db.Playlist; create?: boolean } | null;

function useSession(fontsReady: boolean) {
  const [prefs, setPrefs] = useState(db.initialize);
  const [songs, setSongs] = useState(db.catalog);
  const [lists, setLists] = useState(db.lists);
  const [liked, setLiked] = useState(db.likes);
  const [history, setHistory] = useState(db.history);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [queue, setQueue] = useState<Entry[]>([]);
  const [menu, setMenu] = useState<Menu>(null);
  const [failure, setFailure] = useState(false);
  type Status = Pick<PlaybackState, 'id' | 'index' | 'playing' | 'buffering' | 'error' | 'repeat' | 'shuffle'>;
  const [status, setStatus] = useState<Status>();
  const scheme = useColorScheme();
  const colors = (prefs.theme === 'system' ? scheme : prefs.theme) === 'light' ? light : dark;
  const [themeTransition, setThemeTransition] = useState<{ x: number; y: number; toDark: boolean; seq: number } | null>(null);
  function switchTheme(next: 'system' | 'dark' | 'light', origin?: { x: number; y: number }) {
    const nextDark = (next === 'system' ? scheme : next) !== 'light';
    if (nextDark === colors.dark || prefs.reducedMotion) {
      setPrefs(p => ({ ...p, theme: next }));
      return;
    }
    setThemeTransition(prev => ({
      x: origin?.x ?? 200,
      y: origin?.y ?? 64,
      toDark: nextDark,
      seq: (prev?.seq ?? 0) + 1,
    }));
    setTimeout(() => setPrefs(p => ({ ...p, theme: next })), 180);
  }
  const t = copy[prefs.language];
  const search = useMemo(() => indexCatalog(songs), [songs]);
  const pending = useRef(Promise.resolve());

  function write(operation: () => void) {
    try {
      operation();
      setSaveError(false);
      return true;
    } catch { setSaveError(true); return false; }
  }
  useEffect(() => { queueMicrotask(() => write(() => db.saveSettings(prefs))); }, [prefs]);

  const connected = !!status && !failure;
  useEffect(() => {
    if (connected && prefs.sound) player.sound(JSON.stringify(prefs.sound)).catch(()=>setSaveError(true));
  }, [connected, prefs.sound]);
  function connect() {
    player.connect().catch(() => setFailure(true));
  }
  function collect(clear = false) {
    const target = db.db;
    pending.current = pending.current.then(async () => {
      if (target !== db.db) return;
      await db.collect();
      if (target !== db.db) return;
      if (clear) db.clear();
      setHistory(db.history());
    }).catch(() => setSaveError(true));
  }
  useEffect(() => {
    let revision = -1;
    const state = player.addListener('state', next => {
      if (next.revision <= revision) return;
      revision = next.revision;
      if (next.queue) setQueue(next.queue);
      const { id, index, playing, buffering, error, repeat, shuffle } = next;
      positionStore.update(next);
      setStatus(old => old?.id === id && old.playing === playing && old.error === error
        && old.buffering === buffering && old.index === index && old.repeat === repeat && old.shuffle === shuffle
        ? old : { id, index, playing, buffering, error, repeat, shuffle });
      setFailure(false);
      if (next.pendingHistory) collect();
    });
    const errors = player.addListener('failure', () => setFailure(true));
    connect();
    return () => { state.remove(); errors.remove(); };
  }, []);

  function refresh() {
    setSongs(db.catalog());
    setLists(db.lists());
    setLiked(db.likes());
    setHistory(db.history());
  }
  const cloud = useCloud(prefs,refresh);
  async function pick(linkId?: string) {
    if (busy) return;
    const target = db.db;
    setBusy(true);
    try {
      const result = await getDocumentAsync({ type: 'audio/*', multiple: !linkId, copyToCacheDirectory: false });
      if (result.canceled) return;
      let added = 0, failed = 0, duplicates = 0;
      for (const asset of result.assets) {
        if (target !== db.db) return;
        try {
          const song = await player.importAudio(asset.uri, asset.name);
          if (target !== db.db) return;
          if (linkId) { db.link(linkId, song); added++; }
          else if (db.insertSong({ ...song, added: Date.now() })) added++;
          else duplicates++;
        } catch { failed++; }
      }
      if (target !== db.db) return;
      refresh();
      setPrefs(p => ({ ...p, welcome: false }));
      Alert.alert(t.files, [t.imported + ' · ' + added, t.skipped + ' · ' + duplicates, t.failed + ' · ' + failed].join('\n'));
    } catch { Alert.alert(t.files, t.storage); }
    finally { setBusy(false); }
  }
  function send(action: Action, value = 0) {
    player.command(action, value).catch(() => setFailure(true));
  }
  const lanConnectRef = useRef<ReturnType<typeof useConnect> | null>(null);

  function edit(action: Edit, key = 0, ids: string[] = [], catalog = songs) {
    if (ids.length) {
      if (action === 'set') key = ids.slice(0, key).filter(id => catalog[id]?.uri).length;
      ids = ids.filter(id => catalog[id]?.uri);
      if (!ids.length) { Alert.alert(t.unavailable); return; }
      if (key >= ids.length) key = 0;
    }
    // When Desktop is the active Otofy Connect device, route track plays directly to Desktop so both devices never play at once
    const remote = lanConnectRef.current;
    if (remote?.isControllingRemote && ids.length && (action === 'set' || action === 'mix')) {
      const targetSongs = ids.map(id => catalog[id]).filter(Boolean);
      const startIndex = action === 'mix' ? Math.floor(Math.random() * targetSongs.length) : key;
      if (remote.playRemoteTracks(targetSongs, startIndex)) return;
    }
    const data = ids.map(id => {
      const { title, artist, duration, album, cover } = catalog[id];
      return { id, title, artist, duration, album, cover, audioId: catalog[id].audioId ?? id };
    });
    player.edit(action, key, data).catch(() => setFailure(true));
  }
  function remember(rows: Hit[]) {
    const ids: string[] = [];
    db.saveOnline(rows,ids);
    const catalog = db.catalog();
    setSongs(catalog);
    return { ids,catalog };
  }
  function playOnline(rows: Hit[], start = 0) {
    write(() => {
      const { ids,catalog } = remember(rows);
      edit('set',start,ids,catalog);
    });
  }
  const [job,setJob] = useState('');
  const downloading = useRef<DownloadBatch|null>(null);
  const [paused,setPaused] = useState(false);
  function pauseJob() { setPaused(downloading.current?.toggle() ?? false); }
  function cancelJob() { downloading.current?.cancel(); setPaused(false); }
  async function download(input:Hit[]) {
    if (downloading.current) return;
    const rows = downloadQueue(input,songs);
    if (!rows.length) return;
    const c = downloading.current = new DownloadBatch();
    const target = db.db;
    const ru=prefs.language==='ru';
    const failed:Hit[]=[];
    const reasons=new Set<string>();
    const stopNative=()=>player.cancelAudio();
    c.signal.addEventListener('abort',stopNative);
    let completed=0;
    try {
      for (const [i,row] of rows.entries()) {
        if (!await c.ready() || target !== db.db) break;
        const prefix=t.downloads+' · '+(i+1)+'/'+rows.length;
        const progress=(percent:number)=>{if (!c.signal.aborted) setJob(prefix+' · '+percent+'% · '+row.title);};
        progress(0);
        const file = files.cacheDirectory+'otofy-'+Date.now()+'.part';
        const subscription=player.addListener('downloadProgress',event=>{
          if(event.id===row.id)progress(event.percent);
        });
        try {
          let local;
          if (row.id.startsWith('LOCAL:audius-')) {
            const url=await allowed(row.id,c.signal);
            if (c.signal.aborted) break;
            const task=files.createDownloadResumable(url,file,{},({totalBytesWritten,totalBytesExpectedToWrite})=>{
              if(totalBytesExpectedToWrite>0)progress(Math.floor(100*totalBytesWritten/totalBytesExpectedToWrite));
            });
            const stop=()=>{task.cancelAsync().catch(()=>{});};
            c.signal.addEventListener('abort',stop);
            const result=await task.downloadAsync().finally(()=>c.signal.removeEventListener('abort',stop));
            if (c.signal.aborted) break;
            if (result?.status!==200) throw Error();
            local=await player.importAudio(file,row.title);
          } else {
            local=await player.offlineAudio(row.id,row.title,row.artist,row.duration??0);
          }
          if (c.signal.aborted || target!==db.db) break;
          db.saveOnline([{...row,duration:row.duration||local.duration}],[]);
          db.link(row.id,{...local,cover:local.cover||row.cover||''});
          completed++;
          refresh();
          await player.edit('bind',0,[{...local,id:row.id,audioId:local.id}]).catch(()=>{});
        } catch (error) {
          if (!c.signal.aborted) {
            failed.push(row);
            const code=String((error as {code?:string})?.code);
            if (/^(BOT|DNS|HTTP_\d{3})$/.test(code)) reasons.add(code);
          }
        } finally {
          subscription.remove();
          if(row.id.startsWith('LOCAL:')) await files.deleteAsync(file,{idempotent:true}).catch(()=>{});
        }
      }
      if (!c.signal.aborted && target===db.db) {
        const summary=[(ru?'Сохранено':'Saved')+' · '+completed+'/'+rows.length,
          failed.length ? t.failed+' · '+failed.length : '',[...reasons].join(', '),
          reasons.has('BOT')?(ru?'YouTube запросил проверку. Точной замены в SoundCloud нет.':'YouTube requested verification. No matching SoundCloud track was available.'):'',
          reasons.has('DNS')?(ru?'Проверьте DNS и соединение VPN.':'Check your DNS and VPN connection.'):''
        ].filter(Boolean).join('\n');
        if(failed.length) Alert.alert(t.downloads,summary,[
          {text:t.cancel,style:'cancel'},
          {text:ru?'Повторить ошибки':'Retry failed',onPress:()=>{if(target===db.db)void download(failed);}}
        ]);
        else Alert.alert(t.downloads,summary);
      }
    } finally {
      c.signal.removeEventListener('abort',stopNative);
      downloading.current=null;
      setPaused(false);
      setJob('');
    }
  }

  const lanConnect = useConnect({
    status,
    songs,
    queue,
    getPosition: positionStore.get,
    send,
    edit: (action, key = 0, ids = [], catalog = songs) => {
      if (ids.length) {
        if (action === 'set') key = ids.slice(0, key).filter(id => catalog[id]?.uri).length;
        ids = ids.filter(id => catalog[id]?.uri);
        if (!ids.length) return;
        if (key >= ids.length) key = 0;
      }
      const data = ids.map(id => {
        const { title, artist, duration, album, cover } = catalog[id];
        return { id, title, artist, duration, album, cover, audioId: catalog[id].audioId ?? id };
      });
      player.edit(action, key, data).catch(() => setFailure(true));
    },
    remember,
  });
  useEffect(() => {
    lanConnectRef.current = lanConnect;
  });

  function toggle() { send(status?.playing ? 'pause' : 'play'); }
  function like(id: string) {
    write(() => { db.toggleLike(id); cloud.dirty(); setLiked(db.likes()); });
  }
  function mutate(operation: () => void) {
    return write(() => { operation(); cloud.dirty(); setLists(db.lists()); });
  }
  function retry() {
    if (saveError) {
      write(() => db.saveSettings(prefs));
      collect();
    }
    if (failure || !status) connect();
    else if (status.error) send('play');
  }
  const message = failure ? t.failure : status?.error ? t.playbackError : saveError ? t.storage : null;
  return { cloud, lanConnect, remember, playOnline, download, job, paused, pauseJob, cancelJob, prefs, setPrefs, colors, t, fontsReady, status, message, retry, send, edit, toggle, like,
    themeTransition, clearThemeTransition: () => setThemeTransition(null), switchTheme,
    menu, setMenu, ready: !!status && !failure, songs, search, busy, pick: () => pick(), attach: (id: string) => pick(id), refresh, lists, mutate, liked, history,
    queue, clearHistory: () => collect(true) };
}

// Progress subscribers are independent of the catalog, settings and navigation.
let position = { position: 0, duration: 16000 };
const listeners = new Set<() => void>();
export const positionStore = {
  update(next: PlaybackState) {
    position = { position: Math.min(next.position, next.duration), duration: next.duration };
    listeners.forEach(fn => fn());
  },
  get: () => position,
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },
};

const Context = createContext<ReturnType<typeof useSession> | null>(null);
export function useOtofy() {
  const value = useContext(Context);
  if (!value) throw new Error('Missing Otofy provider');
  return value;
}
export function Session({ children, fontsReady }: PropsWithChildren<{ fontsReady: boolean }>) {
  const value = useSession(fontsReady);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
