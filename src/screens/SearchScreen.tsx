import React, { useEffect, useState, useRef } from 'react';
import {
  Search as SearchIcon,
  X,
  Play,
  Pause,
  MoreVertical,
  Heart,
  Loader2,
  Music,
  Sparkles,
  User,
  CheckCircle2,
  ListMusic,
} from 'lucide-react';
import { useLibraryStore, SearchMode } from '../store/libraryStore';
import { usePlayerStore } from '../store/playerStore';
import { useSettingsStore } from '../store/settingsStore';
import { AudioSource, Track, ArtistItem } from '../core/types';
import { TrackContextMenu } from '../components/common/TrackContextMenu';

export const SearchScreen: React.FC = () => {
  const {
    searchQuery,
    searchResults,
    artistResults,
    searchMode,
    activeSourceFilter,
    isSearching,
    performSearch,
    setSearchMode,
    setSourceFilter,
    toggleLikeTrack,
  } = useLibraryStore();

  const { currentTrack, isPlaying, playTrack, togglePlayPause } = usePlayerStore();
  const { theme } = useSettingsStore();
  const isLight = theme === 'light';

  const [contextTrack, setContextTrack] = useState<Track | null>(null);
  const [isContextOpen, setIsContextOpen] = useState(false);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    performSearch(searchQuery || '');
  }, []);

  const formatDuration = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const handleTrackSelect = (track: Track) => {
    if (currentTrack?.id === track.id) {
      togglePlayPause();
    } else {
      playTrack(track, searchResults);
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

  const handleArtistClick = (artist: ArtistItem) => {
    setSearchMode('tracks');
    performSearch(artist.name, activeSourceFilter, 'tracks');
  };

  const sourcePills: { id: 'all' | AudioSource; label: string }[] = [
    { id: 'all', label: 'Все' },
    { id: 'yt', label: 'YouTube' },
    { id: 'sc', label: 'SoundCloud' },
  ];

  return (
    <div
      className={`flex-1 flex flex-col overflow-y-auto px-4 pt-4 pb-28 no-scrollbar transition-colors duration-200 ${
        isLight ? 'bg-[#F9F9FB] text-zinc-900' : 'bg-black text-white'
      }`}
    >
      {/* Search Header */}
      <div className="mb-3 flex-shrink-0">
        <h1
          className={`text-2xl font-bold tracking-tight ${
            isLight ? 'text-zinc-900' : 'text-white'
          }`}
        >
          Поиск
        </h1>
        <p className={`text-xs mt-0.5 ${isLight ? 'text-zinc-500' : 'text-white/40'}`}>
          Прямой поиск без рекламы и региональных ограничений
        </p>
      </div>

      {/* Capsule Search Input */}
      <div className="relative mb-3 flex-shrink-0">
        <div
          className={`flex items-center w-full h-11 px-3.5 rounded-full backdrop-blur-xl border transition-all ${
            isLight
              ? 'bg-white border-zinc-200 shadow-sm focus-within:border-[#15213C] focus-within:ring-2 focus-within:ring-[#15213C]/10'
              : 'bg-white/[0.06] border-white/10 shadow-lg focus-within:border-white/30 focus-within:bg-white/[0.09]'
          }`}
        >
          <SearchIcon
            className={`w-4 h-4 mr-2.5 flex-shrink-0 ${
              isLight ? 'text-zinc-400' : 'text-white/50'
            }`}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => performSearch(e.target.value)}
            placeholder={
              searchMode === 'artists'
                ? 'Поиск официальных каналов авторов...'
                : 'Треки, альбомы, исполнители...'
            }
            className={`flex-1 bg-transparent text-xs sm:text-sm outline-none font-normal ${
              isLight ? 'text-zinc-900 placeholder-zinc-400' : 'text-white placeholder-white/35'
            }`}
          />
          {searchQuery && (
            <button
              onClick={() => performSearch('')}
              className={`p-1 rounded-full transition-colors ${
                isLight ? 'text-zinc-400 hover:text-[#15213C]' : 'text-white/40 hover:text-white'
              }`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar: Compact mode toggle & Source selection (fits completely without scrolling) */}
      <div className="flex-shrink-0 mb-3 flex items-center justify-between gap-2">
        {/* Mode Selector (Tracks vs Artists) */}
        <div
          className={`p-0.5 rounded-xl border flex gap-1 ${
            isLight ? 'bg-zinc-100 border-zinc-200' : 'bg-white/5 border-white/10'
          }`}
        >
          <button
            onClick={() => setSearchMode('tracks')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all flex items-center gap-1 ${
              searchMode === 'tracks'
                ? isLight
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'bg-white text-black shadow-xs'
                : isLight
                ? 'text-zinc-500 hover:text-zinc-900'
                : 'text-white/50 hover:text-white'
            }`}
          >
            <Music className="w-3 h-3" />
            <span>Треки</span>
          </button>
          <button
            onClick={() => setSearchMode('artists')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all flex items-center gap-1 ${
              searchMode === 'artists'
                ? isLight
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'bg-white text-black shadow-xs'
                : isLight
                ? 'text-zinc-500 hover:text-zinc-900'
                : 'text-white/50 hover:text-white'
            }`}
          >
            <User className="w-3 h-3" />
            <span>Авторы</span>
          </button>
        </div>

        {/* Source Pills (Compact, no Hi-Res fake filter) */}
        <div className="flex items-center gap-1.5">
          {sourcePills.map((pill) => {
            const isActive = activeSourceFilter === pill.id;
            return (
              <button
                key={pill.id}
                onClick={() => setSourceFilter(pill.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-all ${
                  isActive
                    ? isLight
                      ? 'bg-[#15213C] text-white border-[#15213C] font-semibold shadow-xs'
                      : 'bg-white text-black border-white font-semibold shadow-xs'
                    : isLight
                    ? 'bg-white text-zinc-600 border-zinc-200 hover:border-[#15213C]/30'
                    : 'bg-white/5 text-white/60 border-white/10 hover:text-white'
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Header */}
      <div className="flex items-center justify-between mb-2 px-1 flex-shrink-0">
        <span
          className={`text-[11px] font-medium uppercase tracking-wider flex items-center gap-1.5 ${
            isLight ? 'text-zinc-500' : 'text-white/40'
          }`}
        >
          <Sparkles className={`w-3 h-3 ${isLight ? 'text-zinc-400' : 'text-white/40'}`} />
          {searchMode === 'artists'
            ? 'Официальные каналы исполнителей'
            : searchQuery
            ? 'Результаты (в топе оф. релизы)'
            : 'Рекомендованные треки'}
        </span>
        <span className={`text-[11px] font-mono ${isLight ? 'text-zinc-400' : 'text-white/30'}`}>
          {searchMode === 'artists'
            ? `${artistResults.length} авторов`
            : `${searchResults.length} треков`}
        </span>
      </div>

      {/* Main Results View */}
      <div className="flex-1 min-h-0">
        {isSearching ? (
          <div className="py-16 flex flex-col items-center justify-center text-center">
            <Loader2
              className={`w-6 h-6 animate-spin mb-2 ${
                isLight ? 'text-zinc-400' : 'text-white/40'
              }`}
            />
            <span className={`text-xs ${isLight ? 'text-zinc-500' : 'text-white/40'}`}>
              Поиск по официальным каналам и CDN...
            </span>
          </div>
        ) : searchMode === 'artists' ? (
          /* ARTISTS LIST */
          artistResults.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center text-center px-6">
              <User className={`w-10 h-10 mb-2.5 ${isLight ? 'text-zinc-300' : 'text-white/20'}`} />
              <p className={`text-sm font-medium ${isLight ? 'text-zinc-800' : 'text-white/80'}`}>
                {searchQuery ? `Авторы по запросу "${searchQuery}" не найдены` : 'Введите имя исполнителя'}
              </p>
              <p className={`text-xs mt-1 ${isLight ? 'text-zinc-500' : 'text-white/40'}`}>
                Отображаются верифицированные каналы артистов на YouTube и SoundCloud
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {artistResults.map((artist) => (
                <div
                  key={artist.id}
                  onClick={() => handleArtistClick(artist)}
                  className={`p-3 rounded-2xl border flex items-center justify-between cursor-pointer transition-all duration-150 ${
                    isLight
                      ? 'bg-white border-zinc-200/90 hover:bg-zinc-50 hover:border-[#15213C]/30 shadow-xs'
                      : 'bg-[#0E0E14] border-white/10 hover:bg-white/10 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-full overflow-hidden flex-shrink-0 bg-zinc-800 border border-white/10 shadow-sm relative">
                      {artist.avatarUrl ? (
                        <img src={artist.avatarUrl} alt={artist.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-white/50">
                          <User className="w-5 h-5" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h4 className="text-xs sm:text-sm font-bold truncate leading-tight">
                          {artist.name}
                        </h4>
                        {artist.verified && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-blue-400 fill-blue-400/20 flex-shrink-0" />
                        )}
                      </div>
                      <p className={`text-[11px] truncate mt-0.5 ${isLight ? 'text-zinc-500' : 'text-white/50'}`}>
                        {artist.subscribers || 'Официальный артист'}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`text-[9px] font-mono px-2 py-0.5 rounded-full border ${
                      artist.source === 'youtube'
                        ? isLight
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : 'bg-red-500/15 text-red-300 border-red-500/20'
                        : isLight
                        ? 'bg-orange-50 text-orange-700 border-orange-200'
                        : 'bg-orange-500/15 text-orange-300 border-orange-500/20'
                    }`}
                  >
                    {artist.source === 'youtube' ? 'YouTube' : 'SoundCloud'}
                  </span>
                </div>
              ))}
            </div>
          )
        ) : (
          /* TRACKS LIST */
          searchResults.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center text-center px-6">
              <Music className={`w-10 h-10 mb-2.5 ${isLight ? 'text-zinc-300' : 'text-white/20'}`} />
              <p className={`text-sm font-medium ${isLight ? 'text-zinc-800' : 'text-white/80'}`}>
                {searchQuery ? `Треки по запросу "${searchQuery}" не найдены` : 'Начните поиск'}
              </p>
              <p className={`text-xs mt-1 ${isLight ? 'text-zinc-500' : 'text-white/40'}`}>
                Попробуйте изменить запрос или переключить источник
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              {searchResults.map((track) => {
                const isCurrent = currentTrack?.id === track.id;

                return (
                  <div
                    key={track.id}
                    onClick={() => handleTrackSelect(track)}
                    onTouchStart={() => handleTouchStart(track)}
                    onTouchEnd={handleTouchEnd}
                    onMouseDown={() => handleTouchStart(track)}
                    onMouseUp={handleTouchEnd}
                    className={`flex items-center justify-between p-2.5 rounded-2xl cursor-pointer border transition-all duration-150 group select-none ${
                      isCurrent
                        ? isLight
                          ? 'bg-[#15213C]/10 border-[#15213C]/30 shadow-sm'
                          : 'bg-white/10 border-white/20'
                        : isLight
                        ? 'bg-white border-zinc-200/80 hover:bg-zinc-50 hover:border-[#15213C]/25 shadow-xs'
                        : 'bg-[#0a0a0e]/50 border-white/[0.04] hover:bg-white/[0.06] hover:border-white/10'
                    }`}
                  >
                    {/* Left: Artwork & Info */}
                    <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
                      <div
                        className={`relative w-11 h-11 rounded-xl overflow-hidden flex-shrink-0 border ${
                          isLight ? 'border-zinc-200' : 'border-white/10'
                        }`}
                      >
                        <img
                          src={track.coverUrl}
                          alt={track.title}
                          className="w-full h-full object-cover"
                        />
                        <div
                          className={`absolute inset-0 bg-black/40 flex items-center justify-center transition-opacity ${
                            isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                          }`}
                        >
                          {isCurrent && isPlaying ? (
                            <Pause className="w-4 h-4 text-white fill-white" />
                          ) : (
                            <Play className="w-4 h-4 text-white fill-white ml-0.5" />
                          )}
                        </div>
                      </div>

                      <div className="min-w-0 flex-1">
                        <h4
                          className={`text-xs font-semibold tracking-tight truncate ${
                            isCurrent
                              ? isLight
                                ? 'text-[#15213C] font-bold'
                                : 'text-white font-bold'
                              : isLight
                              ? 'text-zinc-800 group-hover:text-[#15213C]'
                              : 'text-white/90 group-hover:text-white'
                          }`}
                        >
                          {track.title}
                        </h4>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span
                            className={`text-[11px] truncate max-w-[140px] ${
                              isLight ? 'text-zinc-500' : 'text-white/50'
                            }`}
                          >
                            {track.artist}
                          </span>
                          <span className={`text-[10px] ${isLight ? 'text-zinc-300' : 'text-white/20'}`}>
                            •
                          </span>
                          <span
                            className={`text-[9px] font-mono px-1.5 py-0.2 rounded-full uppercase font-medium ${
                              track.source === 'yt'
                                ? isLight
                                  ? 'bg-red-50 text-red-700 border border-red-200'
                                  : 'bg-red-500/15 text-red-300 border border-red-500/20'
                                : isLight
                                ? 'bg-orange-50 text-orange-700 border border-orange-200'
                                : 'bg-orange-500/15 text-orange-300 border border-orange-500/20'
                            }`}
                          >
                            {track.source.toUpperCase()}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Right: Duration, Like & Context Menu */}
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <span
                        className={`text-[11px] font-mono mr-1 ${
                          isLight ? 'text-zinc-400' : 'text-white/40'
                        }`}
                      >
                        {formatDuration(track.duration)}
                      </span>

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
                          className={`w-4 h-4 ${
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
                        title="Действия с треком"
                      >
                        <MoreVertical className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        )}
      </div>

      {/* Long-press & 3-dots Context Menu */}
      <TrackContextMenu
        track={contextTrack}
        isOpen={isContextOpen}
        onClose={() => setIsContextOpen(false)}
      />
    </div>
  );
};


