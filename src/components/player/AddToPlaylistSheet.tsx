import React, { useState } from 'react';
import { X, Plus, Check, Music, FolderPlus } from 'lucide-react';
import { useLibraryStore } from '../../store/libraryStore';
import { usePlayerStore } from '../../store/playerStore';
import { useSettingsStore } from '../../store/settingsStore';
import { Track, Playlist } from '../../core/types';
import { CreatePlaylistModal } from '../playlist/CreatePlaylistModal';

interface AddToPlaylistSheetProps {
  isOpen: boolean;
  onClose: () => void;
  track?: Track | null;
}

export const AddToPlaylistSheet: React.FC<AddToPlaylistSheetProps> = ({
  isOpen,
  onClose,
  track,
}) => {
  const { playlists, addTrackToPlaylist, removeTrackFromPlaylist } = useLibraryStore();
  const { currentTrack } = usePlayerStore();
  const { theme } = useSettingsStore();
  const isLight = theme === 'light';

  const [isCreateOpen, setIsCreateOpen] = useState(false);

  if (!isOpen) return null;

  const targetTrack = track || currentTrack;
  if (!targetTrack) return null;

  const isTrackInPlaylist = (pl: Playlist) => {
    return (pl.tracks || []).some((t) => t.id === targetTrack.id);
  };

  const handleToggle = async (pl: Playlist) => {
    if (isTrackInPlaylist(pl)) {
      await removeTrackFromPlaylist(pl.id, targetTrack.id);
    } else {
      await addTrackToPlaylist(pl.id, targetTrack);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-end justify-center animate-in fade-in duration-200">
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
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-bold tracking-tight">Добавить в плейлист</h2>
              <p className={`text-xs truncate max-w-[260px] mt-0.5 ${isLight ? 'text-zinc-500' : 'text-white/40'}`}>
                {targetTrack.title} • {targetTrack.artist}
              </p>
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

          {/* Create New Playlist Button */}
          <button
            onClick={() => setIsCreateOpen(true)}
            className={`w-full py-3 px-4 rounded-2xl border flex items-center gap-3 mb-4 transition-all ${
              isLight
                ? 'bg-zinc-50 border-zinc-200 hover:bg-zinc-100 text-zinc-800'
                : 'bg-white/5 border-white/10 hover:bg-white/10 text-white'
            }`}
          >
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center border shadow-xs ${
                isLight ? 'bg-[#15213C] text-white border-[#15213C]' : 'bg-white text-black border-white'
              }`}
            >
              <Plus className="w-5 h-5" />
            </div>
            <div className="text-left">
              <div className="text-sm font-semibold">Новый плейлист</div>
              <div className={`text-[11px] ${isLight ? 'text-zinc-500' : 'text-white/40'}`}>
                Создать с этим треком
              </div>
            </div>
          </button>

          {/* Playlists List */}
          <div className="flex-1 overflow-y-auto space-y-2 no-scrollbar pb-6">
            {playlists.length === 0 ? (
              <div className="py-8 text-center">
                <FolderPlus className={`w-8 h-8 mx-auto mb-2 ${isLight ? 'text-zinc-300' : 'text-white/20'}`} />
                <p className={`text-xs ${isLight ? 'text-zinc-500' : 'text-white/40'}`}>
                  У вас пока нет плейлистов. Создайте первый!
                </p>
              </div>
            ) : (
              playlists.map((pl) => {
                const inPl = isTrackInPlaylist(pl);
                return (
                  <div
                    key={pl.id}
                    onClick={() => handleToggle(pl)}
                    className={`p-3 rounded-2xl border flex items-center justify-between cursor-pointer transition-all ${
                      inPl
                        ? isLight
                          ? 'bg-[#15213C]/5 border-[#15213C]/30 text-zinc-900'
                          : 'bg-white/10 border-white/20 text-white'
                        : isLight
                        ? 'bg-white border-zinc-200 hover:bg-zinc-50 text-zinc-800'
                        : 'bg-white/[0.03] border-white/5 hover:bg-white/[0.06] text-white/80'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-11 h-11 rounded-xl flex items-center justify-center relative overflow-hidden flex-shrink-0 shadow-sm"
                        style={{ backgroundColor: pl.color || '#374151' }}
                      >
                        {pl.coverUrl ? (
                          <img src={pl.coverUrl} alt={pl.name} className="w-full h-full object-cover" />
                        ) : (
                          <Music className="w-5 h-5 text-white" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-sm font-semibold truncate">{pl.name}</h4>
                        <p className={`text-[11px] truncate ${isLight ? 'text-zinc-500' : 'text-white/40'}`}>
                          {pl.tracks?.length || pl.trackCount || 0} треков
                        </p>
                      </div>
                    </div>

                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center border transition-all ${
                        inPl
                          ? isLight
                            ? 'bg-[#15213C] border-[#15213C] text-white'
                            : 'bg-white border-white text-black'
                          : isLight
                          ? 'border-zinc-300 text-transparent'
                          : 'border-white/20 text-transparent'
                      }`}
                    >
                      <Check className="w-4 h-4" />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <CreatePlaylistModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        initialTrack={targetTrack}
      />
    </>
  );
};
