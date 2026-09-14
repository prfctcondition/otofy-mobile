import { create } from 'zustand';
import { Track, LyricsLine, EqualizerBand, EqualizerPreset } from '../core/types';
import { otofyCore } from '../core';
import { audioEngine } from '../audio/audioEngine';

export const EQUALIZER_PRESETS: EqualizerPreset[] = [
  {
    id: 'flat',
    name: 'Flat',
    bands: [
      { frequency: 32, gain: 0 },
      { frequency: 64, gain: 0 },
      { frequency: 125, gain: 0 },
      { frequency: 250, gain: 0 },
      { frequency: 500, gain: 0 },
      { frequency: 1000, gain: 0 },
      { frequency: 2000, gain: 0 },
      { frequency: 4000, gain: 0 },
      { frequency: 8000, gain: 0 },
      { frequency: 16000, gain: 0 },
    ],
  },
  {
    id: 'bass-boost',
    name: 'Bass Boost',
    bands: [
      { frequency: 32, gain: 7.5 },
      { frequency: 64, gain: 6.0 },
      { frequency: 125, gain: 4.5 },
      { frequency: 250, gain: 2.0 },
      { frequency: 500, gain: 0.5 },
      { frequency: 1000, gain: 0 },
      { frequency: 2000, gain: 0.5 },
      { frequency: 4000, gain: 1.0 },
      { frequency: 8000, gain: 1.5 },
      { frequency: 16000, gain: 2.0 },
    ],
  },
  {
    id: 'vocal-clarity',
    name: 'Vocal Clarity',
    bands: [
      { frequency: 32, gain: -2.0 },
      { frequency: 64, gain: -1.0 },
      { frequency: 125, gain: 0 },
      { frequency: 250, gain: 1.5 },
      { frequency: 500, gain: 3.5 },
      { frequency: 1000, gain: 5.0 },
      { frequency: 2000, gain: 4.0 },
      { frequency: 4000, gain: 2.5 },
      { frequency: 8000, gain: 1.0 },
      { frequency: 16000, gain: 0.5 },
    ],
  },
  {
    id: 'electronic',
    name: 'Electronic',
    bands: [
      { frequency: 32, gain: 6.0 },
      { frequency: 64, gain: 5.0 },
      { frequency: 125, gain: 2.0 },
      { frequency: 250, gain: 0 },
      { frequency: 500, gain: -1.5 },
      { frequency: 1000, gain: 2.0 },
      { frequency: 2000, gain: 3.0 },
      { frequency: 4000, gain: 4.5 },
      { frequency: 8000, gain: 5.0 },
      { frequency: 16000, gain: 5.5 },
    ],
  },
  {
    id: 'rock',
    name: 'Rock',
    bands: [
      { frequency: 32, gain: 4.5 },
      { frequency: 64, gain: 3.5 },
      { frequency: 125, gain: -1.0 },
      { frequency: 250, gain: -2.0 },
      { frequency: 500, gain: 0.5 },
      { frequency: 1000, gain: 2.5 },
      { frequency: 2000, gain: 3.5 },
      { frequency: 4000, gain: 4.0 },
      { frequency: 8000, gain: 4.5 },
      { frequency: 16000, gain: 4.5 },
    ],
  },
];

interface PlayerState {
  currentTrack: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  playbackProgress: number; // 0..1
  volume: number;
  isMuted: boolean;
  isShuffle: boolean;
  repeatMode: 'off' | 'all' | 'one';
  queue: Track[];
  queueIndex: number;
  lyrics: LyricsLine[];
  isLyricsSynced: boolean;
  activeLyricsIndex: number;
  isLyricsLoading: boolean;
  isLyricsViewActive: boolean;
  isNowPlayingModalOpen: boolean;
  isEqualizerOpen: boolean;
  isQueueOpen: boolean;
  isAddToPlaylistOpen: boolean;
  trackForPlaylist: Track | null;
  isRadioMode: boolean;
  equalizerBands: EqualizerBand[];
  currentPreset: string;
  crossfadeSeconds: number;

  // Actions
  initializePlayer: () => Promise<void>;
  playTrack: (track: Track, newQueue?: Track[], asCrossfade?: boolean) => Promise<void>;
  togglePlayPause: () => void;
  seekTo: (seconds: number) => void;
  nextTrack: () => void;
  previousTrack: () => void;
  toggleShuffle: () => void;
  cycleRepeatMode: () => void;
  toggleLikeCurrent: () => Promise<void>;
  downloadCurrentTrack: () => Promise<void>;
  toggleNowPlayingModal: (open?: boolean) => void;
  toggleLyricsView: (active?: boolean) => void;
  toggleEqualizer: (open?: boolean) => void;
  toggleQueueSheet: (open?: boolean) => void;
  toggleAddToPlaylistSheet: (open?: boolean, track?: Track) => void;
  toggleRadioMode: () => void;
  removeFromQueue: (index: number) => void;
  playNextInQueue: (track: Track) => void;
  setBandGain: (frequency: number, gain: number) => Promise<void>;
  applyPreset: (presetId: string) => Promise<void>;
  setCrossfade: (seconds: number) => Promise<void>;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
}

let debounceEqTimer: ReturnType<typeof setTimeout> | null = null;

export const usePlayerStore = create<PlayerState>((set, get) => {
  // Bind audio engine timeupdate
  audioEngine.setTimeUpdateListener((time) => {
    const { duration, lyrics, isLyricsSynced } = get();
    const progress = duration > 0 ? time / duration : 0;

    // Only auto-scroll active lyric index if lyrics are synced
    let activeIdx = 0;
    if (isLyricsSynced && lyrics.length > 0) {
      const timeMs = time * 1000;
      for (let i = 0; i < lyrics.length; i++) {
        if (lyrics[i].timeMs <= timeMs) {
          activeIdx = i;
        } else {
          break;
        }
      }
    }

    set({
      currentTime: time,
      playbackProgress: Math.min(1, Math.max(0, progress)),
      activeLyricsIndex: activeIdx,
    });
  });

  // Bind track ended
  audioEngine.setTrackEndedListener(() => {
    const { repeatMode, nextTrack, seekTo, togglePlayPause } = get();
    if (repeatMode === 'one') {
      seekTo(0);
      togglePlayPause();
    } else {
      nextTrack();
    }
  });

  // Bind crossfade pre-trigger (starts next track fading in before current ends)
  audioEngine.setCrossfadeTriggerListener(async () => {
    const { queue, queueIndex, isShuffle, isRadioMode, currentTrack, playTrack } = get();
    if (queue.length === 0) return;

    let nextIndex = queueIndex + 1;
    if (isShuffle) {
      nextIndex = Math.floor(Math.random() * queue.length);
    } else if (nextIndex >= queue.length) {
      if (isRadioMode && currentTrack) {
        try {
          const recs = await otofyCore.getRadioRecommendations(currentTrack);
          if (recs.length > 0) {
            set((s) => ({ queue: [...s.queue, ...recs] }));
            playTrack(recs[0], undefined, true);
            return;
          }
        } catch {}
      }
      return;
    }

    if (queue[nextIndex]) {
      playTrack(queue[nextIndex], undefined, true);
    }
  });

  return {
    currentTrack: null,
    isPlaying: false,
    currentTime: 0,
    duration: 180,
    playbackProgress: 0,
    volume: 0.85,
    isMuted: false,
    isShuffle: false,
    repeatMode: 'off',
    queue: [],
    queueIndex: 0,
    lyrics: [],
    isLyricsSynced: false,
    activeLyricsIndex: 0,
    isLyricsLoading: false,
    isLyricsViewActive: false,
    isNowPlayingModalOpen: false,
    isEqualizerOpen: false,
    isQueueOpen: false,
    isAddToPlaylistOpen: false,
    trackForPlaylist: null,
    isRadioMode: true,
    equalizerBands: [
      { frequency: 32, gain: 2.5 },
      { frequency: 64, gain: 3.0 },
      { frequency: 125, gain: 1.5 },
      { frequency: 250, gain: 0 },
      { frequency: 500, gain: -1.0 },
      { frequency: 1000, gain: 0.5 },
      { frequency: 2000, gain: 1.8 },
      { frequency: 4000, gain: 2.5 },
      { frequency: 8000, gain: 3.5 },
      { frequency: 16000, gain: 4.0 },
    ],
    currentPreset: 'electronic',
    crossfadeSeconds: 3.0,

    initializePlayer: async () => {
      const library = await otofyCore.getLibrary();
      const initialQueue = library.recentTracks.length > 0 ? library.recentTracks : library.likedTracks;
      if (initialQueue.length > 0 && !get().currentTrack) {
        const firstTrack = initialQueue[0];
        set({
          currentTrack: firstTrack,
          queue: initialQueue,
          queueIndex: 0,
          duration: firstTrack.duration,
        });
        const lyricsData = await otofyCore.getLyrics(firstTrack);
        set({ lyrics: lyricsData.lines, isLyricsSynced: lyricsData.isSynced });
      }
    },

    playTrack: async (track: Track, newQueue?: Track[], asCrossfade = false) => {
      const queue = newQueue || get().queue;
      let qIndex = queue.findIndex((t) => t.id === track.id);
      if (qIndex === -1) {
        queue.push(track);
        qIndex = queue.length - 1;
      }

      set({
        currentTrack: track,
        queue,
        queueIndex: qIndex,
        isPlaying: true,
        currentTime: 0,
        playbackProgress: 0,
        duration: track.duration,
        isLyricsLoading: true,
      });

      // Start audio playback
      audioEngine.startPlayback(track.duration, 0, track.streamUrl, asCrossfade);

      // Resolve high-quality stream
      otofyCore
        .resolveStream(track)
        .then((resolved) => {
          set((s) => ({
            duration: resolved.duration,
            currentTrack: s.currentTrack
              ? { ...s.currentTrack, streamUrl: resolved.streamUrl, duration: resolved.duration }
              : null,
          }));
          if (resolved.streamUrl && get().isPlaying && get().currentTrack?.id === track.id) {
            audioEngine.startPlayback(resolved.duration, get().currentTime, resolved.streamUrl, asCrossfade);
          }
        })
        .catch((err) => {
          console.warn('[PlayerStore] Stream resolution failed:', err);
          set({ isPlaying: false });
        });

      // Fetch lyrics
      try {
        const lyricsData = await otofyCore.getLyrics(track);
        set({
          lyrics: lyricsData.lines,
          isLyricsSynced: lyricsData.isSynced,
          isLyricsLoading: false,
          activeLyricsIndex: 0,
        });
      } catch {
        set({ lyrics: [], isLyricsSynced: false, isLyricsLoading: false });
      }
    },

    togglePlayPause: () => {
      const { isPlaying, currentTrack, queue, duration, currentTime, playTrack } = get();
      if (!currentTrack && queue.length > 0) {
        playTrack(queue[0]);
        return;
      }
      if (!currentTrack) return;

      if (isPlaying) {
        audioEngine.pausePlayback();
        set({ isPlaying: false });
      } else {
        audioEngine.startPlayback(duration, currentTime, currentTrack.streamUrl);
        set({ isPlaying: true });
      }
    },

    seekTo: (seconds: number) => {
      audioEngine.seek(seconds);
      const { duration } = get();
      set({
        currentTime: seconds,
        playbackProgress: duration > 0 ? seconds / duration : 0,
      });
    },

    nextTrack: async () => {
      const { queue, queueIndex, isShuffle, isRadioMode, currentTrack, playTrack } = get();
      if (queue.length === 0) return;

      let nextIndex = queueIndex + 1;
      if (isShuffle) {
        nextIndex = Math.floor(Math.random() * queue.length);
      } else if (nextIndex >= queue.length) {
        // Queue ended: if radio mode is active, fetch recommendations
        if (isRadioMode && currentTrack) {
          try {
            const radioTracks = await otofyCore.getRadioRecommendations(currentTrack);
            if (radioTracks.length > 0) {
              const updatedQueue = [...queue, ...radioTracks];
              set({ queue: updatedQueue });
              playTrack(radioTracks[0], updatedQueue);
              return;
            }
          } catch {}
        }
        nextIndex = 0;
      }

      playTrack(queue[nextIndex]);
    },

    previousTrack: () => {
      const { queue, queueIndex, currentTime, seekTo, playTrack } = get();
      if (currentTime > 3) {
        seekTo(0);
        return;
      }
      if (queue.length === 0) return;

      let prevIndex = queueIndex - 1;
      if (prevIndex < 0) {
        prevIndex = queue.length - 1;
      }
      playTrack(queue[prevIndex]);
    },

    toggleShuffle: () => {
      set((s) => ({ isShuffle: !s.isShuffle }));
    },

    cycleRepeatMode: () => {
      const modes: ('off' | 'all' | 'one')[] = ['off', 'all', 'one'];
      set((s) => {
        const curr = modes.indexOf(s.repeatMode);
        const next = modes[(curr + 1) % modes.length];
        return { repeatMode: next };
      });
    },

    toggleLikeCurrent: async () => {
      const { currentTrack } = get();
      if (!currentTrack) return;

      const newLikedState = await otofyCore.toggleLike(currentTrack.id);
      set((s) => ({
        currentTrack: s.currentTrack ? { ...s.currentTrack, isLiked: newLikedState } : null,
        queue: s.queue.map((t) => (t.id === currentTrack.id ? { ...t, isLiked: newLikedState } : t)),
      }));
    },

    downloadCurrentTrack: async () => {
      const { currentTrack } = get();
      if (!currentTrack) return;
      await otofyCore.downloadTrack(currentTrack);
      set((s) => ({
        currentTrack: s.currentTrack ? { ...s.currentTrack, isDownloaded: true } : null,
        queue: s.queue.map((t) => (t.id === currentTrack.id ? { ...t, isDownloaded: true } : t)),
      }));
    },

    toggleNowPlayingModal: (open?: boolean) => {
      set((s) => ({
        isNowPlayingModalOpen: typeof open === 'boolean' ? open : !s.isNowPlayingModalOpen,
      }));
    },

    toggleLyricsView: (active?: boolean) => {
      set((s) => ({
        isLyricsViewActive: typeof active === 'boolean' ? active : !s.isLyricsViewActive,
      }));
    },

    toggleEqualizer: (open?: boolean) => {
      set((s) => ({
        isEqualizerOpen: typeof open === 'boolean' ? open : !s.isEqualizerOpen,
      }));
    },

    toggleQueueSheet: (open?: boolean) => {
      set((s) => ({
        isQueueOpen: typeof open === 'boolean' ? open : !s.isQueueOpen,
      }));
    },

    toggleAddToPlaylistSheet: (open?: boolean, track?: Track) => {
      set((s) => ({
        isAddToPlaylistOpen: typeof open === 'boolean' ? open : !s.isAddToPlaylistOpen,
        trackForPlaylist: track || s.currentTrack,
      }));
    },

    toggleRadioMode: () => {
      set((s) => ({ isRadioMode: !s.isRadioMode }));
    },

    removeFromQueue: (index: number) => {
      set((s) => {
        const nextQueue = s.queue.filter((_, i) => i !== index);
        let nextIndex = s.queueIndex;
        if (index < s.queueIndex) {
          nextIndex = Math.max(0, nextIndex - 1);
        }
        return { queue: nextQueue, queueIndex: Math.min(nextIndex, nextQueue.length - 1) };
      });
    },

    playNextInQueue: (track: Track) => {
      set((s) => {
        const nextQueue = [...s.queue];
        nextQueue.splice(s.queueIndex + 1, 0, track);
        return { queue: nextQueue };
      });
    },

    setBandGain: async (frequency: number, gain: number) => {
      const { equalizerBands } = get();
      const updatedBands = equalizerBands.map((b) =>
        b.frequency === frequency ? { ...b, gain: Math.max(-12, Math.min(12, gain)) } : b
      );
      set({ equalizerBands: updatedBands, currentPreset: 'custom' });
      audioEngine.updateEqualizerBands(updatedBands);
      if (debounceEqTimer) clearTimeout(debounceEqTimer);
      debounceEqTimer = setTimeout(() => {
        otofyCore.setEqualizerBands(updatedBands).catch(() => {});
      }, 300);
    },

    applyPreset: async (presetId: string) => {
      const found = EQUALIZER_PRESETS.find((p) => p.id === presetId);
      if (!found) return;
      set({ equalizerBands: found.bands, currentPreset: presetId });
      audioEngine.updateEqualizerBands(found.bands);
      await otofyCore.setEqualizerBands(found.bands);
    },

    setCrossfade: async (seconds: number) => {
      set({ crossfadeSeconds: seconds });
      await otofyCore.setCrossfadeDuration(seconds);
    },

    setVolume: (volume: number) => {
      const v = Math.max(0, Math.min(1, volume));
      set({ volume: v, isMuted: v === 0 });
      audioEngine.setVolume(v);
    },

    toggleMute: () => {
      const next = !get().isMuted;
      set({ isMuted: next });
      audioEngine.setMuted(next);
    },
  };
});
