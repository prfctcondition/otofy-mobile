import React, { useEffect, useRef } from 'react';
import { usePlayerStore } from '../../store/playerStore';
import { useSettingsStore } from '../../store/settingsStore';
import { Mic2, Loader2, Sparkles, BookOpen } from 'lucide-react';

export const LyricsView: React.FC = () => {
  const {
    lyrics,
    isLyricsSynced,
    activeLyricsIndex,
    isLyricsLoading,
    seekTo,
  } = usePlayerStore();

  const { theme } = useSettingsStore();
  const isLight = theme === 'light';

  const activeLineRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Auto-scroll to active lyric line smoothly ONLY when synced
  useEffect(() => {
    if (isLyricsSynced && activeLineRef.current && containerRef.current) {
      activeLineRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [activeLyricsIndex, isLyricsSynced]);

  if (isLyricsLoading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
        <Loader2
          className={`w-8 h-8 animate-spin mb-3 ${
            isLight ? 'text-[#15213C]' : 'text-white/40'
          }`}
        />
        <p className={`text-sm ${isLight ? 'text-zinc-600' : 'text-white/50'}`}>
          Searching synchronized lyrics...
        </p>
      </div>
    );
  }

  if (!lyrics || lyrics.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
        <div
          className={`w-12 h-12 rounded-full border flex items-center justify-center mb-3 ${
            isLight
              ? 'bg-zinc-100 border-zinc-200 text-[#15213C]'
              : 'bg-white/5 border-white/10 text-white/40'
          }`}
        >
          <Mic2 className="w-5 h-5" />
        </div>
        <p
          className={`text-sm font-semibold ${
            isLight ? 'text-[#15213C]' : 'text-white/70'
          }`}
        >
          No lyrics available
        </p>
        <p className={`text-xs mt-1 ${isLight ? 'text-zinc-500' : 'text-white/40'}`}>
          Enjoy the instrumental frequencies
        </p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="flex-1 overflow-y-auto px-6 py-8 no-scrollbar space-y-6 relative select-none"
    >
      {/* Sync Mode Badge */}
      <div className="sticky top-0 z-20 flex justify-center pb-2">
        {isLyricsSynced ? (
          <div
            className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium backdrop-blur-md border shadow-sm ${
              isLight
                ? 'bg-white/90 border-[#15213C]/20 text-[#15213C]'
                : 'bg-white/10 border-white/20 text-white'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Синхронизированный текст</span>
          </div>
        ) : (
          <div
            className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium backdrop-blur-md border shadow-sm ${
              isLight
                ? 'bg-zinc-100/90 border-zinc-200 text-zinc-600'
                : 'bg-white/5 border-white/10 text-white/60'
            }`}
          >
            <BookOpen className="w-3 h-3" />
            <span>Текст без синхронизации (Режим чтения)</span>
          </div>
        )}
      </div>

      <div className="h-4" />

      {lyrics.map((line, idx) => {
        const isActive = isLyricsSynced && idx === activeLyricsIndex;
        const isPast = isLyricsSynced && idx < activeLyricsIndex;

        return (
          <div
            key={`${line.timeMs}-${idx}`}
            ref={isActive ? activeLineRef : null}
            onClick={() => {
              if (isLyricsSynced && line.timeMs > 0) {
                seekTo(line.timeMs / 1000);
              }
            }}
            className={`transition-all duration-300 py-1.5 ${
              isLyricsSynced ? 'cursor-pointer' : 'cursor-default'
            } ${
              isActive
                ? 'scale-105 origin-left'
                : isLyricsSynced && (isLight ? 'hover:text-[#15213C]' : 'hover:text-white/80')
            }`}
          >
            <p
              className={`font-semibold tracking-tight transition-all duration-300 leading-relaxed ${
                !isLyricsSynced
                  ? isLight
                    ? 'text-zinc-800 text-xl font-medium'
                    : 'text-white/80 text-xl font-medium'
                  : isActive
                  ? isLight
                    ? 'text-[#15213C] text-2xl drop-shadow-[0_2px_12px_rgba(21,33,60,0.18)] font-bold'
                    : 'text-white text-2xl drop-shadow-[0_0_24px_rgba(255,255,255,0.45)] font-bold'
                  : isPast
                  ? isLight
                    ? 'text-zinc-300 text-lg'
                    : 'text-white/30 text-lg'
                  : isLight
                  ? 'text-zinc-400 text-lg'
                  : 'text-white/40 text-lg'
              }`}
            >
              {line.text}
            </p>
            {line.translation && (
              <p
                className={`text-xs mt-1 transition-all duration-300 ${
                  isActive
                    ? isLight
                      ? 'text-[#15213C]/75 font-normal'
                      : 'text-white/70 font-normal'
                    : isLight
                    ? 'text-zinc-300'
                    : 'text-white/20'
                }`}
              >
                {line.translation}
              </p>
            )}
          </div>
        );
      })}
      <div className="h-28" />
    </div>
  );
};

