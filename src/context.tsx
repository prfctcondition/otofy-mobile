import { File, Paths } from 'expo-file-system';
import { createContext, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { useColorScheme } from 'react-native';
import player, { type Action, type PlaybackState } from '../modules/otofy-player';
import { copy } from './copy';
import { changeList, profileFrom, tracks, type Profile, type Track } from './model';

const dark = {
  dark: true, bg: '#000000', ink: '#ffffff', muted: '#bdbdc2', primary: '#ffffff', onPrimary: '#000000',
  panel: '#101013', raised: '#19191d', sheet: '#0e0e13', border: '#ffffff26', rail: '#ffffff38',
};
const light = {
  dark: false, bg: '#eef2f7', ink: '#142347', muted: '#475569', primary: '#142347', onPrimary: '#fff',
  panel: '#ffffffee', raised: '#ffffffcc', sheet: '#f8faff', border: '#ffffffee', rail: '#14234730',
};

// Small local M2 profile. Media3 keeps the actual queue and playback checkpoint.
const file = new File(Paths.document, 'mosaic-v1.json');
function loadProfile() {
  try {
    return { data: profileFrom(file.exists ? JSON.parse(file.textSync()) : {}), failed: false };
  } catch {
    return { data: profileFrom({}), failed: true };
  }
}

function useSession(fontsReady: boolean) {
  const [initial] = useState(loadProfile);
  const [prefs, setPrefs] = useState(initial.data);
  const [saveError, setSaveError] = useState(initial.failed);
  const scheme = useColorScheme();
  const colors = (prefs.theme === 'system' ? scheme : prefs.theme) === 'light' ? light : dark;
  const [failure, setFailure] = useState(false);
  const [status, setStatus] = useState<Pick<PlaybackState, 'id' | 'playing' | 'buffering' | 'error'>>();
  const observed = useRef<Track | null>(null);
  const [menu, setMenu] = useState<Track | 'queue' | null>(null);

  function save(data: Profile) {
    try {
      file.write(JSON.stringify(data));
      setSaveError(false);
    } catch { setSaveError(true); }
  }
  useEffect(() => {
    if (prefs === initial.data) return;
    const timer = setTimeout(() => save(prefs), 50);
    return () => clearTimeout(timer);
  }, [prefs, initial]);

  function connect() {
    player.connect().catch(() => setFailure(true));
  }
  useEffect(() => {
    let revision = -1;
    const state = player.addListener('state', next => {
      if (next.revision <= revision || !tracks.includes(next.id)) return;
      revision = next.revision;
      const { id, playing, buffering, error } = next;
      positionStore.update(next);
      setStatus(old => old?.id === id && old.playing === playing && old.error === error
        && old.buffering === buffering ? old : { id, playing, buffering, error });
      setFailure(false);
      if (playing && observed.current !== id) {
        observed.current = id;
        setPrefs(p => changeList(p, 'history', id));
      }
    });
    const errors = player.addListener('failure', () => setFailure(true));
    connect();
    return () => { state.remove(); errors.remove(); };
  }, []);

  function send(action: Action, value = 0) {
    player.command(action, value).catch(() => setFailure(true));
  }
  function select(id: Track) {
    send('select', tracks.indexOf(id));
    setMenu(null);
  }
  function toggle() { send(status?.playing ? 'pause' : 'play'); }
  function like(id: Track) {
    setPrefs(p => changeList(p, 'liked', id));
  }
  function retry() {
    if (saveError) save(prefs);
    if (failure || !status) connect();
    else if (status.error) send('play');
  }
  const t = copy[prefs.language];
  const message = failure ? t.failure : status?.error ? t.playbackError : saveError ? t.storage : null;
  return { prefs, setPrefs, colors, t, fontsReady, status, message, retry, send, select, toggle, like,
    menu, setMenu, ready: !!status && !failure };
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
