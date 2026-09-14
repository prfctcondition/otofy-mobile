import React from 'react';
import {
  X,
  User,
  Radio,
  ListPlus,
  Heart,
  PlaySquare,
  Sparkles,
} from 'lucide-react';
import { usePlayerStore } from '../../store/playerStore';
import { useLibraryStore } from '../../store/libraryStore';
import { useSettingsStore } from '../../store/settingsStore';
import { Track } from '../../core/types';
import { otofyCore } from '../../core';

interface TrackContextMenuProps {
  track: Track | null;
  isOpen: boolean;
  onClose: () => void;
  onNavigateToSearch?: () => void;
}

export const TrackContextMenu: React.FC<TrackContextMenuProps> = ({
  track,
  isOpen,
  onClose,
  onNavigateToSearch,
}) => {
  const { playTrack, playNextInQueue, toggleAddToPlaylistSheet } = usePlayerStore();
  const { toggleLikeTrack, performSearch, likedTracks } = useLibraryStore();
  const { theme } = useSettingsStore();
  const isLight = theme === 'light';

  if (!isOpen || !track) return null;

  const isLiked = likedTracks.some((t) => t.id === track.id) || track.isLiked;

  const handleOpenArtist = () => {
    onClose();
    performSearch(track.artist, 'all', 'tracks');
    if (onNavigateToSearch) {
      onNavigateToSearch();
    }
  };

  const handleStartRadio = async () => {
    onClose();
    try {
      const related = await otofyCore.getRadioRecommendations(track);
      const radioQueue = [track, ...related];
      playTrack(track, radioQueue);
    } catch {
      playTrack(track);
    }
  };

  const handleAddToPlaylist = () => {
    onClose();
    toggleAddToPlaylistSheet(true, track);
  };

  const handleToggleLike = async () => {
    await toggleLikeTrack(track.id);
  };

  const handlePlayNext = () => {
    onClose();
    playNextInQueue(track);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-end justify-center animate-in fade-in duration-200">
      <div
        className={`w-full max-w-lg rounded-t-[32px] p-6 border-t border-x shadow-2xl no-scrollbar transition-all duration-300 ${
          isLight
            ? 'bg-white border-zinc-200 text-zinc-900 shadow-[0_-12px_40px_rgba(21,33,60,0.15)]'
            : 'bg-[#0E0E14] border-white/10 text-white shadow-2xl'
        }`}
      >
        {/* Grab handle */}
        <div className="flex justify-center pb-3">
          <div className={`w-10 h-1 rounded-full ${isLight ? 'bg-zinc-300' : 'bg-white/20'}`} />
        </div>

        {/* Track Preview */}
        <div className="flex items-center justify-between mb-5 pb-3 border-b border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={track.coverUrl}
              alt={track.title}
              className="w-12 h-12 rounded-xl object-cover shadow-sm flex-shrink-0"
            />
            <div className="min-w-0">
              <h3 className="text-sm font-bold truncate leading-tight">{track.title}</h3>
              <p className={`text-xs truncate mt-0.5 ${isLight ? 'text-zinc-500' : 'text-white/60'}`}>
                {track.artist}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className={`p-2 rounded-full transition-colors ${
              isLight ? 'text-zinc-400 hover:text-zinc-800 hover:bg-zinc-100' : 'text-white/40 hover:text-white hover:bg-white/10'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Menu Actions */}
        <div className="space-y-1.5 pb-4">
          <button
            onClick={handleOpenArtist}
            className={`w-full p-3 rounded-2xl flex items-center gap-3.5 transition-all ${
              isLight ? 'hover:bg-zinc-100 text-zinc-800' : 'hover:bg-white/10 text-white'
            }`}
          >
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${isLight ? 'bg-zinc-100 text-zinc-700' : 'bg-white/5 text-white/70'}`}>
              <User className="w-4 h-4" />
            </div>
            <div className="text-left">
              <div className="text-xs font-semibold">Открыть автора</div>
              <div className={`text-[10px] ${isLight ? 'text-zinc-500' : 'text-white/40'}`}>
                Найти все релизы {track.artist}
              </div>
            </div>
          </button>

          <button
            onClick={handleStartRadio}
            className={`w-full p-3 rounded-2xl flex items-center gap-3.5 transition-all ${
              isLight ? 'hover:bg-zinc-100 text-zinc-800' : 'hover:bg-white/10 text-white'
            }`}
          >
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${isLight ? 'bg-zinc-100 text-zinc-700' : 'bg-white/5 text-white/70'}`}>
              <Radio className="w-4 h-4" />
            </div>
            <div className="text-left">
              <div className="text-xs font-semibold">Включить радио</div>
              <div className={`text-[10px] ${isLight ? 'text-zinc-500' : 'text-white/40'}`}>
                Бесконечный микс на основе трека
              </div>
            </div>
          </button>

          <button
            onClick={handleAddToPlaylist}
            className={`w-full p-3 rounded-2xl flex items-center gap-3.5 transition-all ${
              isLight ? 'hover:bg-zinc-100 text-zinc-800' : 'hover:bg-white/10 text-white'
            }`}
          >
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${isLight ? 'bg-zinc-100 text-zinc-700' : 'bg-white/5 text-white/70'}`}>
              <ListPlus className="w-4 h-4" />
            </div>
            <div className="text-left">
              <div className="text-xs font-semibold">Добавить в плейлист</div>
              <div className={`text-[10px] ${isLight ? 'text-zinc-500' : 'text-white/40'}`}>
                Сохранить в подборку
              </div>
            </div>
          </button>

          <button
            onClick={handleToggleLike}
            className={`w-full p-3 rounded-2xl flex items-center gap-3.5 transition-all ${
              isLight ? 'hover:bg-zinc-100 text-zinc-800' : 'hover:bg-white/10 text-white'
            }`}
          >
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${isLight ? 'bg-zinc-100 text-zinc-700' : 'bg-white/5 text-white/70'}`}>
              <Heart className={`w-4 h-4 ${isLiked ? 'fill-red-500 text-red-500' : ''}`} />
            </div>
            <div className="text-left">
              <div className="text-xs font-semibold">
                {isLiked ? 'Убрать из любимых' : 'Добавить в любимые'}
              </div>
              <div className={`text-[10px] ${isLight ? 'text-zinc-500' : 'text-white/40'}`}>
                {isLiked ? 'Удалить из Liked Songs' : 'Сохранить в Liked Songs'}
              </div>
            </div>
          </button>

          <button
            onClick={handlePlayNext}
            className={`w-full p-3 rounded-2xl flex items-center gap-3.5 transition-all ${
              isLight ? 'hover:bg-zinc-100 text-zinc-800' : 'hover:bg-white/10 text-white'
            }`}
          >
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${isLight ? 'bg-zinc-100 text-zinc-700' : 'bg-white/5 text-white/70'}`}>
              <PlaySquare className="w-4 h-4" />
            </div>
            <div className="text-left">
              <div className="text-xs font-semibold">Воспроизвести следующим</div>
              <div className={`text-[10px] ${isLight ? 'text-zinc-500' : 'text-white/40'}`}>
                Поставить сразу после текущего трека
              </div>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};
