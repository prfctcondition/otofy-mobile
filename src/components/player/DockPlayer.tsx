import React from 'react';
import { Play, Pause, Disc } from 'lucide-react';
import { usePlayerStore } from '../../store/playerStore';
import { useSettingsStore } from '../../store/settingsStore';

export const DockPlayer: React.FC = () => {
  const {
    currentTrack,
    isPlaying,
    playbackProgress,
    togglePlayPause,
    toggleNowPlayingModal,
  } = usePlayerStore();
  const { theme } = useSettingsStore();
  const isLight = theme === 'light';

  if (!currentTrack) return null;

  return (
    <div className="px-3 pb-2 z-30">
      <div
        onClick={() => toggleNowPlayingModal(true)}
        className={`relative overflow-hidden cursor-pointer rounded-2xl backdrop-blur-2xl p-2 pl-2.5 pr-3 flex items-center justify-between group active:scale-[0.99] transition-all duration-150 ${
          isLight
            ? 'bg-white/95 border border-zinc-200 shadow-[0_8px_30px_rgba(0,0,0,0.08)]'
            : 'bg-[#0e0e14]/90 border border-white/10 shadow-[0_8px_32px_rgba(0,0,0,0.6)]'
        }`}
      >
        {/* Subtle accent glow behind mini-player */}
        <div
          className="absolute -left-4 top-1/2 -translate-y-1/2 w-16 h-16 rounded-full blur-xl opacity-25 pointer-events-none"
          style={{ backgroundColor: currentTrack.accentColor || '#ffffff' }}
        />

        {/* Left: Mini-art and Title/Artist */}
        <div className="flex items-center gap-3 min-w-0 flex-1 mr-3">
          <div
            className={`relative w-10 h-10 rounded-xl overflow-hidden flex-shrink-0 border shadow-sm ${
              isLight ? 'border-zinc-200' : 'border-white/10'
            }`}
          >
            <img
              src={currentTrack.coverUrl}
              alt={currentTrack.title}
              className={`w-full h-full object-cover transition-transform duration-700 ${
                isPlaying ? 'scale-105' : 'scale-100'
              }`}
            />
            {isPlaying && (
              <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                <Disc className="w-4 h-4 text-white/90 animate-spin" />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <h4
              className={`text-xs font-semibold tracking-tight truncate ${
                isLight ? 'text-zinc-900' : 'text-white'
              }`}
            >
              {currentTrack.title}
            </h4>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span
                className={`text-[11px] truncate max-w-[130px] ${
                  isLight ? 'text-zinc-500' : 'text-white/50'
                }`}
              >
                {currentTrack.artist}
              </span>
              <span className={`text-[9px] ${isLight ? 'text-zinc-300' : 'text-white/20'}`}>•</span>
              <span
                className={`text-[9px] font-mono uppercase tracking-wider ${
                  isLight ? 'text-zinc-400' : 'text-white/40'
                }`}
              >
                {currentTrack.source}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Quick Play/Pause Button */}
        <div className="flex items-center gap-1">
          <button
            onClick={(e) => {
              e.stopPropagation();
              togglePlayPause();
            }}
            className={`w-9 h-9 rounded-full flex items-center justify-center shadow-md active:scale-90 hover:scale-105 transition-all ${
              isLight
                ? 'bg-[#15213C] text-white shadow-[0_4px_14px_rgba(21,33,60,0.3)]'
                : 'bg-white text-black'
            }`}
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>
        </div>

        {/* Thin bottom progress line */}
        <div className={`absolute bottom-0 left-0 right-0 h-[2px] ${isLight ? 'bg-zinc-200' : 'bg-white/10'}`}>
          <div
            className={`h-full transition-all duration-150 ${isLight ? 'bg-[#15213C]' : 'bg-white'}`}
            style={{ width: `${playbackProgress * 100}%` }}
          />
        </div>
      </div>
    </div>
  );
};
