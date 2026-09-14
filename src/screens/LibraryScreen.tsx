import React, { useEffect, useState, useRef } from 'react';
import {
  Heart,
  Download,
  FolderPlus,
  Play,
  Pause,
  Music,
  Disc,
  ListMusic,
  Shuffle,
  ChevronLeft,
  Trash2,
  MoreVertical,
  Plus,
} from 'lucide-react';
import { useLibraryStore } from '../store/libraryStore';
import { usePlayerStore } from '../store/playerStore';
import { useSettingsStore } from '../store/settingsStore';
import { Track, Playlist } from '../core/types';
import { CreatePlaylistModal } from '../components/playlist/CreatePlaylistModal';
import { TrackContextMenu } from '../components/common/TrackContextMenu';

export const LibraryScreen: React.FC = () => {
  const {
    playlists,
    likedTracks,
    activeLibraryTab,
    setLibraryTab,
    fetchLibrary,
    toggleLikeTrack,
    deletePlaylist,
    removeTrackFromPlaylist,
  } = useLibraryStore();

  const { currentTrack, isPlaying, playTrack, togglePlayPause } = usePlayerStore();
  const { theme } = useSettingsStore();
  const isLight = theme === 'light';

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [activePlaylistView, setActivePlaylistView] = useState<Playlist | 'liked' | null>(null);
  const [contextTrack, setContextTrack] = useState<Track | null>(null);
  const [isContextOpen, setIsContextOpen] = useState(false);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    fetchLibrary();
  }, []);

  const downloadedTracks = likedTracks.filter((t) => t.isDownloaded);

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

  const handlePlayAll = (tracks: Track[], shuffle = false) => {
    if (tracks.length === 0) return;
    const list = shuffle ? [...tracks].sort(() => Math.random() - 0.5) : tracks;
    playTrack(list[0], list);
  };

  // If a playlist or Liked Songs is opened, show dedicated Detail View
  if (activePlaylistView) {
    const isLikedView = activePlaylistView === 'liked';
    const currentPl = isLikedView ? null : (playlists.find((p) => p.id === (activePlaylistView as Playlist).id) || activePlaylistView);
    const viewTracks = isLikedView ? likedTracks : (currentPl?.tracks || []);
    const title = isLikedView ? 'Любимые треки' : currentPl?.name || 'Плейлист';
    const description = isLikedView
      ? `${likedTracks.length} сохраненных треков • Закрепленная коллекция`
      : currentPl?.description || 'Пользовательский плейлист';

    return (
      <div
        className={`flex-1 flex flex-col overflow-y-auto px-4 pt-4 pb-28 no-scrollbar transition-colors duration-200 ${
          isLight ? 'bg-[#F9F9FB] text-zinc-900' : 'bg-black text-white'
        }`}
      >
        {/* Top Back Nav */}
        <div className="flex items-center justify-between mb-4 flex-shrink-0">
          <button
            onClick={() => setActivePlaylistView(null)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition-all ${
              isLight
                ? 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-100 shadow-xs'
                : 'bg-white/5 border-white/10 text-white/80 hover:bg-white/10'
            }`}
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Назад в медиатеку</span>
          </button>

          {!isLikedView && currentPl && (
            <button
              onClick={async () => {
                if (confirm(`Удалить плейлист "${currentPl.name}"?`)) {
                  await deletePlaylist(currentPl.id);
                  setActivePlaylistView(null);
                }
              }}
              className={`p-2 rounded-full border transition-colors ${
                isLight ? 'text-red-600 border-red-200 hover:bg-red-50' : 'text-red-400 border-red-500/20 hover:bg-red-500/10'
              }`}
              title="Удалить плейлист"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Playlist Hero Banner */}
        <div
          className={`p-5 rounded-3xl border mb-5 shadow-lg relative overflow-hidden flex items-center gap-4 ${
            isLight
              ? 'bg-gradient-to-br from-white via-zinc-50 to-zinc-100 border-zinc-200'
              : 'bg-gradient-to-br from-[#181820] to-[#0A0A0E] border-white/10'
          }`}
        >
          <div
            className={`w-20 h-20 rounded-2xl flex items-center justify-center relative overflow-hidden flex-shrink-0 shadow-md ${
              isLikedView ? 'bg-gradient-to-br from-rose-600 to-red-950' : ''
            }`}
            style={{ backgroundColor: !isLikedView ? currentPl?.color || '#374151' : undefined }}
          >
            {isLikedView ? (
              <Heart className="w-9 h-9 fill-white text-white drop-shadow-md" />
            ) : currentPl?.coverUrl ? (
              <img src={currentPl.coverUrl} alt={title} className="w-full h-full object-cover" />
            ) : (
              <Music className="w-9 h-9 text-white drop-shadow-md" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <span className={`text-[10px] font-mono uppercase tracking-wider ${isLight ? 'text-zinc-500' : 'text-white/40'}`}>
              {isLikedView ? 'PINNED COLLECTION' : 'USER PLAYLIST'}
            </span>
            <h2 className="text-xl font-bold truncate leading-tight mt-0.5">{title}</h2>
            <p className={`text-xs mt-1 truncate ${isLight ? 'text-zinc-500' : 'text-white/50'}`}>
              {description}
            </p>
          </div>
        </div>

        {/* Play & Shuffle Action Buttons */}
        <div className="flex gap-3 mb-5 flex-shrink-0">
          <button
            onClick={() => handlePlayAll(viewTracks, false)}
            disabled={viewTracks.length === 0}
            className={`flex-1 py-3 px-4 rounded-2xl text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-md ${
              viewTracks.length === 0
                ? 'opacity-40 cursor-not-allowed bg-zinc-400 text-white'
                : isLight
                ? 'bg-[#15213C] text-white hover:bg-[#15213C]/90'
                : 'bg-white text-black hover:bg-white/90 shadow-[0_4px_16px_rgba(255,255,255,0.2)]'
            }`}
          >
            <Play className="w-4 h-4 fill-current ml-0.5" />
            <span>Слушать все</span>
          </button>

          <button
            onClick={() => handlePlayAll(viewTracks, true)}
            disabled={viewTracks.length === 0}
            className={`flex-1 py-3 px-4 rounded-2xl text-xs font-bold border transition-all flex items-center justify-center gap-2 ${
              viewTracks.length === 0
                ? 'opacity-40 cursor-not-allowed border-transparent'
                : isLight
                ? 'bg-white border-zinc-200 text-zinc-800 hover:bg-zinc-100 shadow-xs'
                : 'bg-white/5 border-white/10 text-white hover:bg-white/10'
            }`}
          >
            <Shuffle className="w-4 h-4" />
            <span>Перемешать</span>
          </button>
        </div>

        {/* Tracks List */}
        <div className="flex-1 space-y-1.5 pb-6">
          {viewTracks.length === 0 ? (
            <div className="py-12 text-center text-xs opacity-50">
              В этом плейлисте пока нет треков.
            </div>
          ) : (
            viewTracks.map((track, idx) => {
              const isCurrent = currentTrack?.id === track.id;

              return (
                <div
                  key={`${track.id}-${idx}`}
                  onClick={() => handleTrackClick(track, viewTracks)}
                  onTouchStart={() => handleTouchStart(track)}
                  onTouchEnd={handleTouchEnd}
                  onMouseDown={() => handleTouchStart(track)}
                  onMouseUp={handleTouchEnd}
                  className={`flex items-center justify-between p-2.5 rounded-2xl cursor-pointer border transition-all ${
                    isCurrent
                      ? isLight
                        ? 'bg-[#15213C]/10 border-[#15213C]/30 shadow-sm'
                        : 'bg-white/15 border-white/25'
                      : isLight
                      ? 'bg-white border-zinc-200/80 hover:bg-zinc-50 shadow-xs'
                      : 'bg-[#0a0a0e]/60 border-white/[0.05] hover:bg-white/[0.08]'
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
                      <p className={`text-[11px] truncate mt-0.5 ${isLight ? 'text-zinc-500' : 'text-white/50'}`}>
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

                    {!isLikedView && currentPl && (
                      <button
                        onClick={async (e) => {
                          e.stopPropagation();
                          await removeTrackFromPlaylist(currentPl.id, track.id);
                        }}
                        className={`p-1.5 transition-colors ${
                          isLight ? 'text-zinc-400 hover:text-red-600' : 'text-white/40 hover:text-red-400'
                        }`}
                        title="Удалить из плейлиста"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}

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

        <TrackContextMenu
          track={contextTrack}
          isOpen={isContextOpen}
          onClose={() => setIsContextOpen(false)}
        />
      </div>
    );
  }

  // Standard Main Library Overview
  return (
    <div
      className={`flex-1 flex flex-col overflow-y-auto px-4 pt-4 pb-28 no-scrollbar transition-colors duration-200 ${
        isLight ? 'bg-[#F9F9FB] text-zinc-900' : 'bg-black text-white'
      }`}
    >
      {/* Library Title & Create Button */}
      <div className="flex items-center justify-between mb-4 flex-shrink-0">
        <div>
          <h1
            className={`text-2xl font-bold tracking-tight ${
              isLight ? 'text-zinc-900' : 'text-white'
            }`}
          >
            Медиатека
          </h1>
          <p className={`text-xs mt-0.5 ${isLight ? 'text-zinc-500' : 'text-white/40'}`}>
            Коллекции, плейлисты и оффлайн-кэш
          </p>
        </div>
        <button
          onClick={() => setIsCreateOpen(true)}
          className={`px-3 py-1.5 rounded-full border flex items-center gap-1.5 text-xs font-semibold transition-all ${
            isLight
              ? 'bg-white border-zinc-200 text-zinc-700 hover:text-[#15213C] hover:border-[#15213C]/40 hover:bg-zinc-100 shadow-xs'
              : 'bg-white/5 border-white/10 text-white/80 hover:text-white hover:bg-white/10'
          }`}
          title="Создать плейлист"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Создать</span>
        </button>
      </div>

      {/* Hero Liked Songs Banner (Clickable to open full Liked Songs playlist) */}
      <div
        onClick={() => setActivePlaylistView('liked')}
        className={`flex-shrink-0 relative overflow-hidden cursor-pointer rounded-3xl p-5 mb-5 border shadow-xl group transition-all duration-200 ${
          isLight
            ? 'border-[#15213C]/15 bg-gradient-to-br from-white via-[#F5F7FA] to-[#EAEFF7] shadow-[0_10px_30px_rgba(21,33,60,0.06)] hover:border-[#15213C]/30'
            : 'border-white/15 bg-gradient-to-br from-white/15 via-[#121218] to-black hover:border-white/25'
        }`}
      >
        <div
          className={`absolute top-0 right-0 w-48 h-48 rounded-full blur-2xl pointer-events-none -mr-10 -mt-10 group-hover:scale-110 transition-transform duration-500 ${
            isLight ? 'bg-[#15213C]/10' : 'bg-white/10'
          }`}
        />

        <div className="relative z-10 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shadow-md transition-transform group-hover:scale-105 ${
                isLight
                  ? 'bg-[#15213C] text-white shadow-[0_4px_14px_rgba(21,33,60,0.25)]'
                  : 'bg-white text-black'
              }`}
            >
              <Heart
                className={`w-5 h-5 ${
                  isLight ? 'fill-white text-white' : 'fill-black text-black'
                }`}
              />
            </div>

            <div
              className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 group-hover:scale-105 active:scale-95 transition-all shadow-md ${
                isLight
                  ? 'bg-[#15213C] text-white shadow-[0_4px_16px_rgba(21,33,60,0.3)] hover:bg-[#15213C]/90'
                  : 'bg-white text-black shadow-[0_4px_20px_rgba(255,255,255,0.3)] hover:bg-white/90'
              }`}
            >
              <Play
                className={`w-5 h-5 ml-0.5 ${
                  isLight ? 'fill-white text-white' : 'fill-black text-black'
                }`}
              />
            </div>
          </div>

          <div>
            <h2
              className={`text-xl font-bold tracking-tight leading-tight ${
                isLight ? 'text-[#15213C]' : 'text-white'
              }`}
            >
              Любимые треки (Liked Songs)
            </h2>
            <p
              className={`text-xs font-mono mt-1 ${
                isLight ? 'text-[#15213C]/70' : 'text-white/60'
              }`}
            >
              {likedTracks.length} треков • Нажмите для открытия списка
            </p>
          </div>
        </div>
      </div>

      {/* Tabs Filter */}
      <div className="flex gap-2 mb-4 flex-shrink-0">
        <button
          onClick={() => setLibraryTab('playlists')}
          className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium border transition-all ${
            activeLibraryTab === 'playlists'
              ? isLight
                ? 'bg-[#15213C] text-white border-[#15213C] shadow-sm font-semibold'
                : 'bg-white text-black border-white shadow-sm font-semibold'
              : isLight
              ? 'bg-white text-zinc-600 border-zinc-200 hover:border-[#15213C]/30 hover:text-[#15213C] shadow-sm'
              : 'bg-white/5 text-white/70 border-white/10 hover:text-white'
          }`}
        >
          <ListMusic className="w-3.5 h-3.5" />
          <span>Плейлисты ({playlists.length})</span>
        </button>

        <button
          onClick={() => setLibraryTab('downloaded')}
          className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium border transition-all ${
            activeLibraryTab === 'downloaded'
              ? isLight
                ? 'bg-[#15213C] text-white border-[#15213C] shadow-sm font-semibold'
                : 'bg-white text-black border-white shadow-sm font-semibold'
              : isLight
              ? 'bg-white text-zinc-600 border-zinc-200 hover:border-[#15213C]/30 hover:text-[#15213C] shadow-sm'
              : 'bg-white/5 text-white/70 border-white/10 hover:text-white'
          }`}
        >
          <Download className="w-3.5 h-3.5" />
          <span>Оффлайн ({downloadedTracks.length})</span>
        </button>
      </div>

      {/* Playlists Tab Content */}
      {activeLibraryTab === 'playlists' && (
        <div className="space-y-2">
          {playlists.length === 0 ? (
            <div className="py-12 text-center">
              <FolderPlus className={`w-8 h-8 mx-auto mb-2 ${isLight ? 'text-zinc-300' : 'text-white/20'}`} />
              <p className={`text-xs ${isLight ? 'text-zinc-500' : 'text-white/40'}`}>
                Плейлистов пока нет. Нажмите «Создать», чтобы добавить первый!
              </p>
            </div>
          ) : (
            playlists.map((pl) => (
              <div
                key={pl.id}
                onClick={() => setActivePlaylistView(pl)}
                className={`flex items-center gap-3.5 p-3 rounded-2xl border cursor-pointer transition-all ${
                  isLight
                    ? 'bg-white border-zinc-200/90 hover:bg-zinc-50 hover:border-zinc-300 shadow-xs'
                    : 'bg-[#0a0a0d] border-white/[0.06] hover:bg-white/[0.04] hover:border-white/15'
                }`}
              >
                <div
                  className="w-12 h-12 rounded-xl flex items-center justify-center overflow-hidden flex-shrink-0 shadow-sm"
                  style={{ backgroundColor: pl.color || '#374151' }}
                >
                  {pl.coverUrl ? (
                    <img src={pl.coverUrl} alt={pl.name} className="w-full h-full object-cover" />
                  ) : (
                    <Music className="w-6 h-6 text-white" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h4
                    className={`text-xs sm:text-sm font-bold truncate leading-tight ${
                      isLight ? 'text-zinc-900' : 'text-white'
                    }`}
                  >
                    {pl.name}
                  </h4>
                  <p className={`text-[11px] mt-0.5 truncate ${isLight ? 'text-zinc-500' : 'text-white/40'}`}>
                    {pl.description || 'Пользовательский плейлист'}
                  </p>
                  <div className="flex items-center gap-2 mt-1">
                    <span className={`text-[10px] font-mono ${isLight ? 'text-zinc-500' : 'text-white/50'}`}>
                      {pl.tracks?.length || pl.trackCount || 0} треков
                    </span>
                    <span className={`text-[10px] ${isLight ? 'text-zinc-300' : 'text-white/20'}`}>•</span>
                    <span className={`text-[10px] ${isLight ? 'text-zinc-500' : 'text-white/40'}`}>
                      {pl.updatedAt || 'Recently'}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Downloaded Offline Tab Content */}
      {activeLibraryTab === 'downloaded' && (
        <div className="space-y-1.5">
          {downloadedTracks.length === 0 ? (
            <div className="py-12 text-center">
              <Music className={`w-8 h-8 mx-auto mb-2 ${isLight ? 'text-zinc-400' : 'text-white/30'}`} />
              <p className={`text-xs ${isLight ? 'text-zinc-500' : 'text-white/50'}`}>
                Нет загруженных оффлайн-треков
              </p>
            </div>
          ) : (
            downloadedTracks.map((track) => {
              const isCurrent = currentTrack?.id === track.id;
              return (
                <div
                  key={track.id}
                  onClick={() => handleTrackClick(track, downloadedTracks)}
                  className={`flex items-center justify-between p-2.5 rounded-2xl cursor-pointer border transition-all ${
                    isCurrent
                      ? isLight
                        ? 'bg-[#15213C]/10 border-[#15213C]/30 shadow-sm'
                        : 'bg-white/10 border-white/20'
                      : isLight
                      ? 'bg-white border-zinc-200/80 hover:bg-zinc-50 shadow-xs'
                      : 'bg-[#0a0a0e]/60 border-white/[0.05] hover:bg-white/[0.05]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
                    <img
                      src={track.coverUrl}
                      alt={track.title}
                      className="w-10 h-10 rounded-xl object-cover"
                    />
                    <div className="min-w-0">
                      <h4 className="text-xs font-semibold truncate">{track.title}</h4>
                      <p className={`text-[11px] truncate mt-0.5 ${isLight ? 'text-zinc-500' : 'text-white/50'}`}>
                        {track.artist}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleLikeTrack(track.id);
                    }}
                    className="p-1.5"
                  >
                    <Heart className="w-4 h-4 fill-red-500 text-red-500" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Create Playlist Modal */}
      <CreatePlaylistModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
      />

      <TrackContextMenu
        track={contextTrack}
        isOpen={isContextOpen}
        onClose={() => setIsContextOpen(false)}
      />
    </div>
  );
};
