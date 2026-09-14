import { create } from 'zustand';
import { Track, Playlist, AudioSource, ArtistItem } from '../core/types';
import { otofyCore } from '../core';

export type SearchMode = 'tracks' | 'artists';

interface LibraryState {
  playlists: Playlist[];
  likedTracks: Track[];
  recentTracks: Track[];
  searchResults: Track[];
  artistResults: ArtistItem[];
  searchQuery: string;
  searchMode: SearchMode;
  activeSourceFilter: 'all' | AudioSource;
  isLoadingLibrary: boolean;
  isSearching: boolean;
  activeLibraryTab: 'playlists' | 'downloaded' | 'albums';

  // Actions
  fetchLibrary: () => Promise<void>;
  performSearch: (query: string, source?: 'all' | AudioSource, mode?: SearchMode) => Promise<void>;
  setSearchMode: (mode: SearchMode) => void;
  setSourceFilter: (source: 'all' | AudioSource) => void;
  setLibraryTab: (tab: 'playlists' | 'downloaded' | 'albums') => void;
  toggleLikeTrack: (trackId: string) => Promise<void>;
  createPlaylist: (
    name: string,
    description?: string,
    color?: string,
    icon?: string,
    coverUrl?: string
  ) => Promise<Playlist>;
  addTrackToPlaylist: (playlistId: string, track: Track) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  deletePlaylist: (playlistId: string) => Promise<void>;
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  playlists: [],
  likedTracks: [],
  recentTracks: [],
  searchResults: [],
  artistResults: [],
  searchQuery: '',
  searchMode: 'tracks',
  activeSourceFilter: 'all',
  isLoadingLibrary: false,
  isSearching: false,
  activeLibraryTab: 'playlists',

  fetchLibrary: async () => {
    set({ isLoadingLibrary: true });
    try {
      const data = await otofyCore.getLibrary();
      set({
        playlists: data.playlists,
        likedTracks: data.likedTracks,
        recentTracks: data.recentTracks,
        isLoadingLibrary: false,
      });
    } catch {
      set({ isLoadingLibrary: false });
    }
  },

  performSearch: async (query: string, source, mode) => {
    const currentSource = source || get().activeSourceFilter;
    const currentMode = mode || get().searchMode;
    set({ searchQuery: query, isSearching: true, searchMode: currentMode });

    try {
      if (currentMode === 'artists') {
        const artists = await otofyCore.searchArtists(query);
        set({ artistResults: artists, isSearching: false });
      } else {
        const results = await otofyCore.search(query, currentSource);
        set({ searchResults: results, isSearching: false });
      }
    } catch {
      set({ searchResults: [], artistResults: [], isSearching: false });
    }
  },

  setSearchMode: (mode) => {
    set({ searchMode: mode });
    const { searchQuery, activeSourceFilter, performSearch } = get();
    performSearch(searchQuery, activeSourceFilter, mode);
  },

  setSourceFilter: (source) => {
    set({ activeSourceFilter: source });
    const { searchQuery, searchMode, performSearch } = get();
    performSearch(searchQuery, source, searchMode);
  },

  setLibraryTab: (tab) => {
    set({ activeLibraryTab: tab });
  },

  toggleLikeTrack: async (trackId: string) => {
    const isLiked = await otofyCore.toggleLike(trackId);
    set((s) => ({
      likedTracks: isLiked
        ? [...s.likedTracks]
        : s.likedTracks.filter((t) => t.id !== trackId),
      searchResults: s.searchResults.map((t) => (t.id === trackId ? { ...t, isLiked } : t)),
      recentTracks: s.recentTracks.map((t) => (t.id === trackId ? { ...t, isLiked } : t)),
    }));
    get().fetchLibrary();
  },

  createPlaylist: async (name, description = '', color = '#6366f1', icon = 'Music', coverUrl = '') => {
    const newPl = await otofyCore.createPlaylist(name, description, color, icon, coverUrl);
    set((s) => ({ playlists: [newPl, ...s.playlists] }));
    return newPl;
  },

  addTrackToPlaylist: async (playlistId: string, track: Track) => {
    await otofyCore.addTrackToPlaylist(playlistId, track);
    await get().fetchLibrary();
  },

  removeTrackFromPlaylist: async (playlistId: string, trackId: string) => {
    await otofyCore.removeTrackFromPlaylist(playlistId, trackId);
    await get().fetchLibrary();
  },

  deletePlaylist: async (playlistId: string) => {
    await otofyCore.deletePlaylist(playlistId);
    await get().fetchLibrary();
  },
}));
