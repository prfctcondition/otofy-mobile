import React, { useState } from 'react';
import { X, Play, Trash2, Radio, Music, Sparkles, ChevronDown } from 'lucide-react';
import { usePlayerStore } from '../../store/playerStore';
import { useSettingsStore } from '../../store/settingsStore';
import { Track } from '../../core/types';

export const QueueSheet: React.FC = () => {
  const {
    queue,
    queueIndex,
    currentTrack,
    isPlaying,
    isQueueOpen,
    isRadioMode,
    toggleQueueSheet,
    toggleRadioMode,
    playTrack,
    removeFromQueue,
  } = usePlayerStore();

  const { theme } = useSettingsStore();
  const isLight = theme === 'light';

  // Display limit for virtualized/paginated queue (show first 30, then load more)
  const [displayLimit, setDisplayLimit] = useState(30);

  if (!isQueueOpen) return null;

  const upNextTracks = queue.slice(queueIndex + 1);
  const visibleUpNext = upNextTracks.slice(0, displayLimit);
  const remainingCount = upNextTracks.length - visibleUpNext.length;

  return (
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
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold tracking-tight">Очередь воспроизведения</h2>
            <p className={`text-xs mt-0.5 ${isLight ? 'text-zinc-500' : 'text-white/40'}`}>
              Всего в очереди: {queue.length} треков
            </p>
          </div>
          <button
            onClick={() => toggleQueueSheet(false)}
            className={`p-2 rounded-full transition-colors ${
              isLight ? 'text-zinc-400 hover:text-zinc-800 hover:bg-zinc-100' : 'text-white/40 hover:text-white hover:bg-white/10'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Radio Mode Pill Toggle */}
        <div
          onClick={toggleRadioMode}
          className={`flex items-center justify-between p-3 rounded-2xl border mb-4 cursor-pointer transition-all ${
            isRadioMode
              ? isLight
                ? 'bg-[#15213C]/5 border-[#15213C]/20 text-[#15213C]'
                : 'bg-indigo-500/10 border-indigo-500/30 text-indigo-300'
              : isLight
              ? 'bg-zinc-50 border-zinc-200 text-zinc-600'
              : 'bg-white/5 border-white/10 text-white/50'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Radio className={`w-4 h-4 ${isRadioMode ? 'animate-pulse' : ''}`} />
            <div>
              <div className="text-xs font-bold">Радио похожих треков (Autoplay)</div>
              <div className="text-[10px] opacity-75">
                {isRadioMode ? 'Бесконечный подбор при окончании очереди' : 'Воспроизведение остановится в конце'}
              </div>
            </div>
          </div>
          <div
            className={`w-9 h-5 rounded-full transition-colors relative p-0.5 ${
              isRadioMode
                ? isLight ? 'bg-[#15213C]' : 'bg-indigo-500'
                : isLight ? 'bg-zinc-300' : 'bg-white/20'
            }`}
          >
            <div
              className={`w-4 h-4 rounded-full bg-white transition-transform ${
                isRadioMode ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </div>
        </div>

        {/* Current Track Section */}
        {currentTrack && (
          <div className="mb-4">
            <span className={`text-[11px] font-semibold uppercase tracking-wider block mb-2 px-1 ${isLight ? 'text-zinc-400' : 'text-white/40'}`}>
              Сейчас играет
            </span>
            <div
              className={`p-3 rounded-2xl border flex items-center justify-between ${
                isLight
                  ? 'bg-white border-[#15213C]/20 shadow-sm'
                  : 'bg-white/10 border-white/15'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={currentTrack.coverUrl}
                  alt={currentTrack.title}
                  className="w-11 h-11 rounded-xl object-cover shadow-sm flex-shrink-0"
                />
                <div className="min-w-0">
                  <h4 className="text-sm font-bold truncate leading-tight">{currentTrack.title}</h4>
                  <p className={`text-xs truncate mt-0.5 ${isLight ? 'text-zinc-500' : 'text-white/60'}`}>
                    {currentTrack.artist}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-xs font-mono px-2 py-1 rounded-lg bg-emerald-500/10 text-emerald-500">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                <span>PLAYING</span>
              </div>
            </div>
          </div>
        )}

        {/* Up Next List */}
        <div className="flex-1 overflow-y-auto no-scrollbar space-y-1.5 pb-6">
          <div className="flex items-center justify-between px-1 mb-2">
            <span className={`text-[11px] font-semibold uppercase tracking-wider ${isLight ? 'text-zinc-400' : 'text-white/40'}`}>
              Далее в очереди ({upNextTracks.length})
            </span>
          </div>

          {visibleUpNext.length === 0 ? (
            <div className="py-8 text-center">
              <Music className={`w-8 h-8 mx-auto mb-2 ${isLight ? 'text-zinc-300' : 'text-white/20'}`} />
              <p className={`text-xs ${isLight ? 'text-zinc-500' : 'text-white/40'}`}>
                Очередь пуста. Включите радио или добавьте треки!
              </p>
            </div>
          ) : (
            visibleUpNext.map((track, i) => {
              const actualQueueIndex = queueIndex + 1 + i;
              return (
                <div
                  key={`${track.id}-${actualQueueIndex}`}
                  className={`group p-2.5 rounded-xl border flex items-center justify-between transition-all ${
                    isLight
                      ? 'bg-zinc-50/70 border-zinc-200/80 hover:bg-zinc-100/90'
                      : 'bg-white/[0.03] border-white/5 hover:bg-white/[0.07]'
                  }`}
                >
                  <div
                    onClick={() => playTrack(track, queue)}
                    className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                  >
                    <img
                      src={track.coverUrl}
                      alt={track.title}
                      className="w-10 h-10 rounded-lg object-cover flex-shrink-0"
                    />
                    <div className="min-w-0">
                      <h4 className="text-xs font-semibold truncate leading-tight">{track.title}</h4>
                      <p className={`text-[11px] truncate mt-0.5 ${isLight ? 'text-zinc-500' : 'text-white/40'}`}>
                        {track.artist}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => removeFromQueue(actualQueueIndex)}
                    className={`p-2 rounded-lg opacity-60 hover:opacity-100 transition-colors ${
                      isLight ? 'text-zinc-400 hover:text-red-600 hover:bg-red-50' : 'text-white/40 hover:text-red-400 hover:bg-red-500/10'
                    }`}
                    title="Удалить из очереди"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}

          {/* Load More Button */}
          {remainingCount > 0 && (
            <button
              onClick={() => setDisplayLimit((prev) => prev + 30)}
              className={`w-full py-2.5 mt-2 rounded-xl text-xs font-semibold border flex items-center justify-center gap-2 transition-all ${
                isLight
                  ? 'bg-zinc-100 hover:bg-zinc-200 border-zinc-200 text-zinc-700'
                  : 'bg-white/5 hover:bg-white/10 border-white/10 text-white/70'
              }`}
            >
              <ChevronDown className="w-4 h-4" />
              <span>Показать еще ({remainingCount} треков)</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
