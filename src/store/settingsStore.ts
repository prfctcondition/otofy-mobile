import { create } from 'zustand';

export type ThemeMode = 'dark' | 'light';

interface AuthAccount {
  connected: boolean;
  username: string;
  avatarUrl?: string;
  connectedAt?: string;
}

interface SettingsState {
  theme: ThemeMode;
  ytMusicAuth: AuthAccount;
  soundcloudAuth: AuthAccount;
  audioQuality: 'auto' | 'high' | 'lossless';
  normalizeVolume: boolean;
  gaplessPlayback: boolean;
  offlineCacheSizeMb: number;

  // Actions
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  connectYtMusic: (username?: string) => void;
  disconnectYtMusic: () => void;
  connectSoundcloud: (username?: string) => void;
  disconnectSoundcloud: () => void;
  setAudioQuality: (quality: 'auto' | 'high' | 'lossless') => void;
  setNormalizeVolume: (val: boolean) => void;
  setGaplessPlayback: (val: boolean) => void;
  refreshCacheSize: () => void;
  clearCache: () => void;
}

const STORAGE_THEME_KEY = 'otofy_theme';
const initialTheme: ThemeMode = (localStorage.getItem(STORAGE_THEME_KEY) as ThemeMode) || 'dark';

export function computeRealCacheSizeMb(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const tracks = localStorage.getItem('otofy_mobile_cached_tracks') || '';
    const recents = localStorage.getItem('otofy_mobile_recents') || '';
    const downloads = localStorage.getItem('otofy_mobile_downloaded') || '';
    // Approximate UTF-16 character size in bytes
    const totalBytes = (tracks.length + recents.length + downloads.length) * 2;
    return totalBytes / (1024 * 1024);
  } catch {
    return 0;
  }
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  theme: initialTheme,
  ytMusicAuth: {
    connected: false,
    username: '',
  },
  soundcloudAuth: {
    connected: false,
    username: '',
  },
  audioQuality: 'lossless',
  normalizeVolume: true,
  gaplessPlayback: true,
  offlineCacheSizeMb: computeRealCacheSizeMb(),

  setTheme: (theme: ThemeMode) => {
    localStorage.setItem(STORAGE_THEME_KEY, theme);
    set({ theme });
  },

  toggleTheme: () => {
    const next = get().theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem(STORAGE_THEME_KEY, next);
    set({ theme: next });
  },

  connectYtMusic: (username = 'otofy_listener@gmail.com') => {
    set({
      ytMusicAuth: {
        connected: true,
        username,
        avatarUrl: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&auto=format&fit=crop&q=80',
        connectedAt: new Date().toLocaleDateString(),
      },
    });
  },

  disconnectYtMusic: () => {
    set({
      ytMusicAuth: {
        connected: false,
        username: '',
      },
    });
  },

  connectSoundcloud: (username = 'waveform_drifter') => {
    set({
      soundcloudAuth: {
        connected: true,
        username,
        avatarUrl: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=100&auto=format&fit=crop&q=80',
        connectedAt: new Date().toLocaleDateString(),
      },
    });
  },

  disconnectSoundcloud: () => {
    set({
      soundcloudAuth: {
        connected: false,
        username: '',
      },
    });
  },

  setAudioQuality: (quality) => set({ audioQuality: quality }),
  setNormalizeVolume: (val) => set({ normalizeVolume: val }),
  setGaplessPlayback: (val) => set({ gaplessPlayback: val }),
  refreshCacheSize: () => set({ offlineCacheSizeMb: computeRealCacheSizeMb() }),
  clearCache: () => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        // Safely clear ONLY cached track data & recents. NEVER wipe playlists, likes, or equalizer
        localStorage.removeItem('otofy_mobile_cached_tracks');
        localStorage.removeItem('otofy_mobile_recents');
        localStorage.removeItem('otofy_mobile_downloaded');
      }
    } catch {}
    set({ offlineCacheSizeMb: 0 });
  },
}));
