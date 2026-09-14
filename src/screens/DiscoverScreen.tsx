import React, { useEffect, useState, useRef } from 'react';
import { Play, Pause, Disc, Radio, Sparkles, TrendingUp, Settings as SettingsIcon, X, MoreVertical, Heart, History } from 'lucide-react';
import { useLibraryStore } from '../store/libraryStore';
import { usePlayerStore } from '../store/playerStore';
import { useSettingsStore } from '../store/settingsStore';
import { Track, Playlist } from '../core/types';
import { TrackContextMenu } from '../components/common/TrackContextMenu';

interface DiscoverScreenProps {
  onOpenSettings?: () => void;
  onNavigate?: (tab: 'discover' | 'search' | 'library' | 'settings') => void;
}

export const DiscoverScreen: React.FC<DiscoverScreenProps> = ({ onOpenSettings, onNavigate }) => {
  const { playlists, recentTracks, fetchLibrary, toggleLikeTrack } = useLibraryStore();
  const { currentTrack, isPlaying, playTrack, togglePlayPause } = usePlayerStore();
  const { theme } = useSettingsStore();
  const isLight = theme === 'light';

  const [isRecentsSheetOpen, setIsRecentsSheetOpen] = useState(false);
  const [contextTrack, setContextTrack] = useState<Track | null>(null);
  const [isContextOpen, setIsContextOpen] = useState(false);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    fetchLibrary();
  }, []);

  const handleTrackClick = (track: Track, queueList: Track[]) => {
    if (currentTrack?.id === track.id) {
      togglePlayPause();
    } else {
      playTrack(track, queueList);
    }
  };

  const handleTouchStart = (track: Track) => {
    longPressTimer.current = setTimeout(() => {
      setContextTrack(track);
      setIsContextOpen(true);
    }, 500);
  };

  const handleTouchEnd = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  const handlePlaylistClick = (playlist: Playlist) => {
    if (recentTracks.length > 0) {
      playTrack(recentTracks[0], recentTracks);
    }
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Ohayō (おはよう)';
    if (hour < 18) return 'Konnichiwa (こんにちは)';
    return 'Konbanwa (こんばんは)';
  };

  return (
    <div
      className={`flex-1 flex flex-col overflow-y-auto px-4 pt-4 pb-28 no-scrollbar relative transition-colors duration-200 ${
        isLight ? 'bg-[#F9F9FB] text-zinc-900' : 'bg-black text-white'
      }`}
    >
      {/* Background soft ambient radial glow */}
      <div
        className={`absolute top-0 right-0 w-72 h-72 rounded-full blur-3xl pointer-events-none -z-10 ${
          isLight
            ? 'bg-gradient-to-br from-zinc-300/30 to-transparent'
            : 'bg-gradient-to-br from-white/10 to-transparent'
        }`}
      />

      {/* Header with Japanese Minimalist Typography */}
      <div className="mb-6">
        <div className="flex items-center justify-between">
          <span
            className={`text-[11px] font-mono tracking-widest uppercase ${
              isLight ? 'text-zinc-500' : 'text-white/40'
            }`}
          >
            OTOFY // 音楽
          </span>
          <div className="flex items-center gap-2">
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border ${
                isLight
                  ? 'bg-[#15213C]/5 border-[#15213C]/15 text-[#15213C]'
                  : 'bg-white/5 border-white/10 text-white/70'
              }`}
            >
              <Radio className={`w-3 h-3 ${isLight ? 'text-[#15213C]' : 'text-white/60'} animate-pulse`} />
              <span className="text-[10px] font-mono">LOSSLESS BITSTREAM</span>
            </div>
            {onOpenSettings && (
              <button
                onClick={onOpenSettings}
                className={`p-1.5 rounded-full border transition-colors ${
                  isLight
                    ? 'bg-white border-zinc-200 text-zinc-600 hover:text-[#15213C] hover:border-[#15213C]/30 shadow-xs'
                    : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                }`}
                title="Settings"
              >
                <SettingsIcon className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
        <h1
          className={`text-2xl font-bold tracking-tight mt-1 ${
            isLight ? 'text-zinc-950' : 'text-white'
          }`}
        >
          {getGreeting()}
        </h1>
        <p
          className={`text-xs mt-0.5 ${
            isLight ? 'text-zinc-500' : 'text-white/40'
          }`}
        >
          Curated frequencies for nocturnal focus and drift
        </p>
      </div>

      {/* Quick Mix / Recently Played Grid */}
      <div className="mb-7">
        <div className="flex items-center justify-between mb-3 px-0.5">
          <h2
            onClick={() => setIsRecentsSheetOpen(true)}
            className={`text-sm font-semibold tracking-tight flex items-center gap-2 cursor-pointer transition-colors ${
              isLight ? 'text-zinc-900 hover:text-[#15213C]' : 'text-white hover:text-white/80'
            }`}
          >
            <Sparkles className={`w-3.5 h-3.5 ${isLight ? 'text-zinc-500' : 'text-white/60'}`} />
            Recently Played & Quick Mix
          </h2>
          <button
            onClick={() => setIsRecentsSheetOpen(true)}
            className={`text-[11px] font-mono px-2.5 py-1 rounded-full border transition-all ${
              isLight
                ? 'bg-zinc-100 hover:bg-[#15213C] hover:text-white border-zinc-200 text-zinc-600 shadow-xs'
                : 'bg-white/5 hover:bg-white/15 border-white/10 text-white/70'
            }`}
          >
            Все 50 треков →
          </button>
        </div>

        {recentTracks.length === 0 ? (
          <div
            className={`p-4 rounded-3xl border transition-all ${
              isLight
                ? 'bg-white border-zinc-200/90 shadow-sm'
                : 'bg-white/[0.04] border-white/10'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span
                className={`text-[10px] font-mono tracking-wider ${
                  isLight ? 'text-zinc-500' : 'text-white/40'
                }`}
              >
                START LISTENING
              </span>
              <Sparkles className={`w-3.5 h-3.5 ${isLight ? 'text-zinc-500' : 'text-white/50'}`} />
            </div>
            <h3
              className={`text-base font-bold tracking-tight ${
                isLight ? 'text-zinc-900' : 'text-white'
              }`}
            >
              Multi-Source Audio Network
            </h3>
            <p
              className={`text-xs mt-1 leading-relaxed ${
                isLight ? 'text-zinc-600' : 'text-white/60'
              }`}
            >
              Search and stream millions of tracks on YouTube Music and SoundCloud in lossless clarity.
            </p>
            <div className="flex flex-wrap gap-1.5 mt-3">
              {['Lofi Beats', 'Synthwave', 'Phonk Drift', 'Rock Classics', 'Nocturnal Ambient'].map(
                (vibe) => (
                  <button
                    key={vibe}
                    onClick={() => {
                      useLibraryStore.getState().performSearch(vibe);
                      onNavigate?.('search');
                    }}
                    className={`text-[11px] px-3 py-1 rounded-full border transition-all ${
                      isLight
                        ? 'bg-zinc-100 hover:bg-[#15213C] hover:text-white border-zinc-200 text-zinc-700'
                        : 'bg-white/5 hover:bg-white hover:text-black border-white/10 text-white/80'
                    }`}
                  >
                    {vibe}
                  </button>
                )
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            {recentTracks.map((track) => {
              const isCurrent = currentTrack?.id === track.id;

              return (
                <div
                  key={track.id}
                  onClick={() => handleTrackClick(track, recentTracks)}
                  className={`flex items-center gap-2.5 p-2 rounded-2xl cursor-pointer border transition-all duration-200 group relative overflow-hidden ${
                    isCurrent
                      ? isLight
                        ? 'bg-[#15213C]/10 border-[#15213C]/30 shadow-sm'
                        : 'bg-white/15 border-white/25 shadow-md'
                      : isLight
                      ? 'bg-white border-zinc-200/80 hover:bg-zinc-50 hover:border-[#15213C]/20 shadow-xs'
                      : 'bg-[#0b0b0f]/80 border-white/[0.06] hover:bg-white/[0.08] hover:border-white/15'
                  }`}
                >
                  <div
                    className={`relative w-12 h-12 rounded-xl overflow-hidden flex-shrink-0 border ${
                      isLight ? 'border-zinc-200' : 'border-white/10'
                    }`}
                  >
                    <img
                      src={track.coverUrl}
                      alt={track.title}
                      className="w-full h-full object-cover"
                    />
                    {isCurrent && (
                      <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                        {isPlaying ? (
                          <Pause className="w-4 h-4 text-white fill-white" />
                        ) : (
                          <Play className="w-4 h-4 text-white fill-white ml-0.5" />
                        )}
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <h4
                      className={`text-xs font-semibold tracking-tight truncate ${
                        isCurrent && isLight
                          ? 'text-[#15213C] font-bold'
                          : isLight
                          ? 'text-zinc-900'
                          : 'text-white'
                      }`}
                    >
                      {track.title}
                    </h4>
                    <p
                      className={`text-[10px] truncate mt-0.5 ${
                        isLight ? 'text-zinc-500' : 'text-white/50'
                      }`}
                    >
                      {track.artist}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Curated Editorial Playlists */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-3 px-0.5">
          <h2
            className={`text-sm font-semibold tracking-tight flex items-center gap-2 ${
              isLight ? 'text-zinc-900' : 'text-white'
            }`}
          >
            <TrendingUp className={`w-3.5 h-3.5 ${isLight ? 'text-zinc-500' : 'text-white/60'}`} />
            Curated Collections
          </h2>
          <span
            className={`text-[11px] font-mono ${
              isLight ? 'text-zinc-400' : 'text-white/40'
            }`}
          >
            Archive
          </span>
        </div>

        {playlists.length === 0 ? (
          <div className="grid grid-cols-2 gap-2.5">
            {[
              {
                title: 'Cyberpunk & Synth',
                query: 'Synthwave Darkwave',
                count: 'Live Streams',
                color: 'from-purple-900/40 to-blue-900/20',
              },
              {
                title: 'Tokyo Lofi Chill',
                query: 'Tokyo Lofi Hip Hop Beats',
                count: 'Live Streams',
                color: 'from-amber-900/40 to-rose-900/20',
              },
              {
                title: 'Phonk Gym Drift',
                query: 'Aggressive Phonk Drift',
                count: 'Live Streams',
                color: 'from-red-900/40 to-orange-900/20',
              },
              {
                title: 'Deep Night Study',
                query: 'Ambient Chillout Study',
                count: 'Live Streams',
                color: 'from-emerald-900/40 to-teal-900/20',
              },
            ].map((vibe) => (
              <div
                key={vibe.title}
                onClick={() => {
                  useLibraryStore.getState().performSearch(vibe.query);
                  onNavigate?.('search');
                }}
                className={`p-3 rounded-2xl border cursor-pointer transition-all duration-200 group relative overflow-hidden ${
                  isLight
                    ? 'bg-white border-zinc-200/90 hover:border-zinc-300 shadow-xs'
                    : 'bg-[#0a0a0d] border-white/10 hover:border-white/20'
                }`}
              >
                <div
                  className={`w-full h-16 rounded-xl mb-2 bg-gradient-to-br ${vibe.color} flex items-center justify-center border border-white/10`}
                >
                  <Play
                    className={`w-5 h-5 ${
                      isLight ? 'text-zinc-700' : 'text-white/80'
                    } group-hover:scale-110 transition-transform ml-0.5`}
                  />
                </div>
                <h4
                  className={`text-xs font-semibold truncate ${
                    isLight ? 'text-zinc-900' : 'text-white'
                  }`}
                >
                  {vibe.title}
                </h4>
                <p
                  className={`text-[10px] font-mono mt-0.5 ${
                    isLight ? 'text-zinc-500' : 'text-white/40'
                  }`}
                >
                  {vibe.count}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3.5">
            {playlists.map((pl) => (
              <div
                key={pl.id}
                onClick={() => handlePlaylistClick(pl)}
                className={`group cursor-pointer rounded-2xl border p-2.5 transition-all duration-200 ${
                  isLight
                    ? 'bg-white border-zinc-200/90 hover:border-zinc-300 hover:shadow-sm'
                    : 'bg-[#0a0a0d] border-white/10 hover:border-white/25 hover:bg-white/[0.04]'
                }`}
              >
                <div
                  className={`relative aspect-square rounded-xl overflow-hidden mb-2.5 border ${
                    isLight ? 'border-zinc-200' : 'border-white/10'
                  }`}
                >
                  <img
                    src={pl.coverUrl}
                    alt={pl.name}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div
                    className={`absolute top-2 right-2 px-2 py-0.5 rounded-full backdrop-blur-md border text-[9px] font-mono ${
                      isLight
                        ? 'bg-white/80 border-zinc-200 text-zinc-800'
                        : 'bg-black/70 border-white/10 text-white/80'
                    }`}
                  >
                    {pl.trackCount} tracks
                  </div>
                  <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <div className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shadow-lg">
                      <Play className="w-4 h-4 fill-black ml-0.5" />
                    </div>
                  </div>
                </div>

                <h3
                  className={`text-xs font-semibold tracking-tight truncate ${
                    isLight ? 'text-zinc-900' : 'text-white'
                  }`}
                >
                  {pl.name}
                </h3>
                <p
                  className={`text-[10px] line-clamp-2 mt-0.5 leading-snug ${
                    isLight ? 'text-zinc-500' : 'text-white/45'
                  }`}
                >
                  {pl.description}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* FLAC Master Soundstage Section */}
      <div
        className={`p-4 rounded-3xl border relative overflow-hidden mb-4 ${
          isLight
            ? 'bg-white border-zinc-200/90 shadow-sm'
            : 'bg-gradient-to-r from-white/[0.06] to-white/[0.02] border-white/10'
        }`}
      >
        <div className="flex items-center justify-between mb-2">
          <span
            className={`text-[10px] font-mono tracking-wider ${
              isLight ? 'text-zinc-500' : 'text-white/50'
            }`}
          >
            HARDWARE PASS-THROUGH
          </span>
          <Disc
            className={`w-4 h-4 animate-spin-slow ${
              isLight ? 'text-zinc-600' : 'text-white/60'
            }`}
          />
        </div>
        <h3
          className={`text-base font-bold tracking-tight ${
            isLight ? 'text-zinc-900' : 'text-white'
          }`}
        >
          Liquid Audio Engine
        </h3>
        <p
          className={`text-xs mt-1 max-w-[260px] leading-relaxed ${
            isLight ? 'text-zinc-600' : 'text-white/60'
          }`}
        >
          Zero-noise floor amplification with low-latency synchronized lyrics and precision 10-band equalization.
        </p>
      </div>

      {/* Recents History Full Sheet (Up to 50 tracks) */}
      {isRecentsSheetOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-end justify-center animate-in fade-in duration-200">
          <div
            className={`w-full max-w-lg rounded-t-[32px] p-6 border-t border-x shadow-2xl max-h-[85vh] flex flex-col no-scrollbar transition-all duration-300 ${
              isLight
                ? 'bg-white border-zinc-200 text-zinc-900 shadow-[0_-12px_40px_rgba(21,33,60,0.15)]'
                : 'bg-[#0E0E14] border-white/10 text-white shadow-2xl'
            }`}
          >
            {/* Grab handle */}
            <div className="flex justify-center pb-3">
              <div className={`w-10 h-1 rounded-full ${isLight ? 'bg-zinc-300' : 'bg-white/20'}`} />
            </div>

            {/* Header */}
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-lg font-bold tracking-tight">История воспроизведения</h2>
                <p className={`text-xs mt-0.5 leading-snug ${isLight ? 'text-zinc-500' : 'text-white/50'}`}>
                  История последних 50 воспроизведенных треков. Нажмите на любой трек для запуска воспроизведения.
                </p>
              </div>
              <button
                onClick={() => setIsRecentsSheetOpen(false)}
                className={`p-2 rounded-full transition-colors flex-shrink-0 ml-2 ${
                  isLight ? 'text-zinc-400 hover:text-zinc-800 hover:bg-zinc-100' : 'text-white/40 hover:text-white hover:bg-white/10'
                }`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Track List */}
            <div className="flex-1 overflow-y-auto no-scrollbar space-y-1.5 pb-6">
              {recentTracks.length === 0 ? (
                <div className="py-12 text-center text-xs opacity-50">
                  История воспроизведения пуста. Запустите любой трек!
                </div>
              ) : (
                recentTracks.slice(0, 50).map((track, idx) => {
                  const isCurrent = currentTrack?.id === track.id;
                  return (
                    <div
                      key={`${track.id}-${idx}`}
                      onClick={() => handleTrackClick(track, recentTracks)}
                      onTouchStart={() => handleTouchStart(track)}
                      onTouchEnd={handleTouchEnd}
                      onMouseDown={() => handleTouchStart(track)}
                      onMouseUp={handleTouchEnd}
                      className={`flex items-center justify-between p-2.5 rounded-2xl cursor-pointer border transition-all ${
                        isCurrent
                          ? isLight
                            ? 'bg-[#15213C]/10 border-[#15213C]/30'
                            : 'bg-white/15 border-white/25'
                          : isLight
                          ? 'bg-zinc-50/70 border-zinc-200/80 hover:bg-zinc-100'
                          : 'bg-white/[0.03] border-white/5 hover:bg-white/[0.07]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
                        <img
                          src={track.coverUrl}
                          alt={track.title}
                          className="w-10 h-10 rounded-xl object-cover flex-shrink-0"
                        />
                        <div className="min-w-0">
                          <h4 className="text-xs font-semibold truncate leading-tight">{track.title}</h4>
                          <p className={`text-[11px] truncate mt-0.5 ${isLight ? 'text-zinc-500' : 'text-white/40'}`}>
                            {track.artist}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleLikeTrack(track.id);
                          }}
                          className={`p-1.5 transition-colors ${
                            isLight ? 'text-zinc-400 hover:text-zinc-800' : 'text-white/40 hover:text-white'
                          }`}
                        >
                          <Heart
                            className={`w-3.5 h-3.5 ${
                              track.isLiked
                                ? isLight
                                  ? 'text-red-500 fill-red-500'
                                  : 'text-white fill-white'
                                : ''
                            }`}
                          />
                        </button>

                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setContextTrack(track);
                            setIsContextOpen(true);
                          }}
                          className={`p-1.5 transition-colors ${
                            isLight ? 'text-zinc-400 hover:text-zinc-700' : 'text-white/30 hover:text-white/80'
                          }`}
                        >
                          <MoreVertical className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Long-press & 3-dots Context Menu */}
      <TrackContextMenu
        track={contextTrack}
        isOpen={isContextOpen}
        onClose={() => setIsContextOpen(false)}
        onNavigateToSearch={() => onNavigate?.('search')}
      />
    </div>
  );
};

