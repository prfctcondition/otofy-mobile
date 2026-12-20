import { getDocumentAsync } from 'expo-document-picker';
import * as db from './library';
import { indexCatalog } from './search';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { Alert, useColorScheme } from 'react-native';
import player, { type Action, type Entry, type Edit, type PlaybackState } from '../modules/otofy-player';
import { copy } from './copy';


const dark = {
  dark: true, bg: '#000000', ink: '#ffffff', muted: '#bdbdc2', primary: '#ffffff', onPrimary: '#000000',
  panel: '#101013', raised: '#19191d', sheet: '#0e0e13', border: '#ffffff26', rail: '#ffffff38',
};
const light = {
  dark: false, bg: '#eef2f7', ink: '#142347', muted: '#475569', primary: '#142347', onPrimary: '#fff',
  panel: '#ffffffee', raised: '#ffffffcc', sheet: '#f8faff', border: '#ffffffee', rail: '#14234730',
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

  function connect() {
    player.connect().catch(() => setFailure(true));
  }
  function collect(clear = false) {
    pending.current = pending.current.then(async () => {
      await db.collect();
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
  async function pick(linkId?: string) {
    if (busy) return;
    setBusy(true);
    try {
      const result = await getDocumentAsync({ type: 'audio/*', multiple: !linkId, copyToCacheDirectory: false });
      if (result.canceled) return;
      let added = 0, failed = 0, duplicates = 0;
      for (const asset of result.assets) {
        try {
          const song = await player.importAudio(asset.uri, asset.name);
          if (linkId) { db.link(linkId, song); added++; }
          else if (db.insertSong({ ...song, added: Date.now() })) added++;
          else duplicates++;
        } catch { failed++; }
      }
      refresh();
      setPrefs(p => ({ ...p, welcome: false }));
      Alert.alert(t.files, [t.imported + ' · ' + added, t.skipped + ' · ' + duplicates, t.failed + ' · ' + failed].join('\n'));
    } catch { Alert.alert(t.files, t.storage); }
    finally { setBusy(false); }
  }
  function send(action: Action, value = 0) {
    player.command(action, value).catch(() => setFailure(true));
  }
  function edit(action: Edit, key = 0, ids: string[] = []) {
    if (ids.length) {
      if (action === 'set') key = ids.slice(0, key).filter(id => songs[id]?.uri).length;
      ids = ids.filter(id => songs[id]?.uri);
      if (!ids.length) { Alert.alert(t.unavailable); return; }
      if (key >= ids.length) key = 0;
    }
    const data = ids.map(id => {
      const { title, artist, duration } = songs[id];
      return { id, title, artist, duration, audioId: songs[id].audioId ?? id };
    });
    player.edit(action, key, data).catch(() => setFailure(true));
  }
  function toggle() { send(status?.playing ? 'pause' : 'play'); }
  function like(id: string) {
    write(() => { db.toggleLike(id); setLiked(db.likes()); });
  }
  function mutate(operation: () => void) {
    return write(() => { operation(); setLists(db.lists()); });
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
  return { prefs, setPrefs, colors, t, fontsReady, status, message, retry, send, edit, toggle, like,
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
