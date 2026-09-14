import React, { useState } from 'react';
import { motion, AnimatePresence, PanInfo } from 'motion/react';
import {
  ChevronDown,
  Heart,
  Shuffle,
  SkipBack,
  Play,
  Pause,
  SkipForward,
  Repeat,
  Repeat1,
  Sliders,
  Mic2,
  Download,
  Share2,
  Disc,
  ListPlus,
  ListMusic,
} from 'lucide-react';
import { usePlayerStore } from '../../store/playerStore';
import { useSettingsStore } from '../../store/settingsStore';
import { LyricsView } from './LyricsView';
import { AddToPlaylistSheet } from './AddToPlaylistSheet';
import { QueueSheet } from './QueueSheet';

export const NowPlayingModal: React.FC = () => {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    playbackProgress,
    isShuffle,
    repeatMode,
    isNowPlayingModalOpen,
    isLyricsViewActive,
    toggleNowPlayingModal,
    toggleLyricsView,
    togglePlayPause,
    seekTo,
    nextTrack,
    previousTrack,
    toggleShuffle,
    cycleRepeatMode,
    toggleLikeCurrent,
    downloadCurrentTrack,
    toggleEqualizer,
    toggleQueueSheet,
    toggleAddToPlaylistSheet,
  } = usePlayerStore();

  const { theme } = useSettingsStore();
  const isLight = theme === 'light';

  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubTime, setScrubTime] = useState(0);

  if (!isNowPlayingModalOpen || !currentTrack) return null;

  const formatTime = (secs: number) => {
    const totalSecs = Math.floor(secs);
    const m = Math.floor(totalSecs / 60);
    const s = totalSecs % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    // If swiped down past threshold, close modal
    if (info.offset.y > 100 || info.velocity.y > 500) {
      toggleNowPlayingModal(false);
    }
  };

  const displayTime = isScrubbing ? scrubTime : currentTime;
  const remainingTime = Math.max(0, duration - displayTime);
  const displayProgress = duration > 0 ? displayTime / duration : 0;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-40 flex flex-col justify-end pointer-events-auto select-none">
        {/* 100% Solid Fullscreen Backdrop - No Transparency, No Gaps */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className={`absolute inset-0 ${
            isLight ? 'bg-white' : 'bg-black'
          }`}
          onClick={() => toggleNowPlayingModal(false)}
        />

        {/* Dynamic ambient color glow from track cover */}
        <div
          className={`absolute -top-24 left-1/2 -translate-x-1/2 w-[340px] h-[340px] rounded-full pointer-events-none transition-all duration-700 ${
            isLight ? 'opacity-15 blur-[120px]' : 'opacity-35 blur-[140px]'
          }`}
          style={{ backgroundColor: currentTrack.accentColor || '#4f46e5' }}
        />

        {/* Modal Container with swipe-to-dismiss (100% Solid Seamless Fullscreen, No top round curve) */}
        <motion.div
          drag="y"
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0.05, bottom: 0.7 }}
          onDragEnd={handleDragEnd}
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', damping: 30, stiffness: 300 }}
          className={`relative w-full h-full max-w-lg mx-auto flex flex-col justify-between p-6 pt-3 pb-8 overflow-hidden rounded-none border-none ${
            isLight
              ? 'bg-[#FFFFFF] text-[#121214]'
              : 'bg-[#000000] text-white'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Top Grab Bar & Nav Header */}
          <div>
            <div className="flex justify-center pt-1 pb-3 cursor-grab active:cursor-grabbing">
              <div
                className={`w-10 h-1 rounded-full ${
                  isLight ? 'bg-zinc-300' : 'bg-white/25'
                }`}
              />
            </div>

            <div className="flex items-center justify-between px-1">
              <button
                onClick={() => toggleNowPlayingModal(false)}
                className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors ${
                  isLight
                    ? 'bg-zinc-100 border-zinc-200 text-zinc-700 hover:text-[#15213C] hover:bg-zinc-200 shadow-xs'
                    : 'bg-white/5 border-white/10 text-white/70 hover:text-white hover:bg-white/10'
                }`}
              >
                <ChevronDown className="w-5 h-5" />
              </button>

              <div className="flex flex-col items-center max-w-[180px] text-center">
                <span
                  className={`text-[10px] uppercase font-mono tracking-widest ${
                    isLight ? 'text-zinc-400' : 'text-white/40'
                  }`}
                >
                  PLAYING FROM
                </span>
                <span
                  className={`text-xs font-semibold truncate w-full ${
                    isLight ? 'text-[#15213C]' : 'text-white/90'
                  }`}
                >
                  {currentTrack.album}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => toggleAddToPlaylistSheet(true, currentTrack)}
                  className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors ${
                    isLight
                      ? 'bg-zinc-100 border-zinc-200 text-zinc-700 hover:text-[#15213C] hover:bg-zinc-200 shadow-xs'
                      : 'bg-white/5 border-white/10 text-white/70 hover:text-white hover:bg-white/10'
                  }`}
                  title="Add to Playlist"
                >
                  <ListPlus className="w-4 h-4" />
                </button>
                <button
                  onClick={() => toggleEqualizer(true)}
                  className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors ${
                    isLight
                      ? 'bg-zinc-100 border-zinc-200 text-zinc-700 hover:text-[#15213C] hover:bg-zinc-200 shadow-xs'
                      : 'bg-white/5 border-white/10 text-white/70 hover:text-white hover:bg-white/10'
                  }`}
                  title="Studio Equalizer"
                >
                  <Sliders className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Middle Body: Artwork or Karaoke Lyrics */}
          {isLyricsViewActive ? (
            <LyricsView />
          ) : (
            <div className="my-auto py-4 flex flex-col items-center justify-center">
              {/* Artwork with ambient blur reflection */}
              <div className="relative w-64 h-64 sm:w-72 sm:h-72 group">
                <div
                  className={`absolute inset-0 rounded-3xl blur-2xl transition-transform duration-500 group-hover:scale-105 ${
                    isLight ? 'opacity-25' : 'opacity-40'
                  }`}
                  style={{
                    backgroundImage: `url(${currentTrack.coverUrl})`,
                    backgroundSize: 'cover',
                  }}
                />
                <img
                  src={currentTrack.coverUrl}
                  alt={currentTrack.title}
                  className={`relative w-full h-full object-cover rounded-3xl border ${
                    isLight
                      ? 'border-zinc-200 shadow-[0_20px_45px_rgba(21,33,60,0.15)]'
                      : 'border-white/15 shadow-[0_20px_50px_rgba(0,0,0,0.8)]'
                  }`}
                />

                {/* Source format badge in corner */}
                <div
                  className={`absolute bottom-3 left-3 px-2.5 py-1 rounded-full backdrop-blur-md border flex items-center gap-1.5 shadow-lg ${
                    isLight
                      ? 'bg-white/90 border-zinc-200 text-[#15213C]'
                      : 'bg-black/60 border-white/15 text-white/90'
                  }`}
                >
                  <Disc
                    className={`w-3 h-3 animate-spin-slow ${
                      isLight ? 'text-[#15213C]' : 'text-white/70'
                    }`}
                  />
                  <span className="text-[10px] font-mono font-medium tracking-tight uppercase">
                    {currentTrack.source === 'flac' ? 'Hi-Res FLAC' : currentTrack.source.toUpperCase()}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Bottom Area: Metadata, Scrub Timeline, Controls */}
          <div className="space-y-4 px-1">
            {/* Track Info & Like / Actions */}
            <div className="flex items-center justify-between">
              <div className="flex-1 min-w-0 pr-3">
                <h2
                  className={`text-xl font-bold tracking-tight truncate ${
                    isLight ? 'text-[#15213C]' : 'text-white'
                  }`}
                >
                  {currentTrack.title}
                </h2>
                <div className="flex items-center gap-2 mt-0.5">
                  <p
                    className={`text-sm font-medium truncate ${
                      isLight ? 'text-zinc-600' : 'text-white/60'
                    }`}
                  >
                    {currentTrack.artist}
                  </p>
                  <span className={`text-xs ${isLight ? 'text-zinc-300' : 'text-white/20'}`}>
                    •
                  </span>
                  <span
                    className={`text-[11px] font-mono ${
                      isLight ? 'text-zinc-400' : 'text-white/40'
                    }`}
                  >
                    {currentTrack.bitrate || '1411 kbps'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={downloadCurrentTrack}
                  title="Download Track"
                  className={`w-9 h-9 rounded-full flex items-center justify-center border transition-all ${
                    currentTrack.isDownloaded
                      ? isLight
                        ? 'bg-[#15213C]/10 text-[#15213C] border-[#15213C]/30 shadow-xs'
                        : 'bg-white/15 text-white border-white/20'
                      : isLight
                      ? 'bg-zinc-100 text-zinc-400 border-zinc-200 hover:text-[#15213C] hover:bg-zinc-200'
                      : 'bg-white/5 text-white/40 border-white/10 hover:text-white'
                  }`}
                >
                  <Download className="w-4 h-4" />
                </button>

                <button
                  onClick={toggleLikeCurrent}
                  title="Like track"
                  className={`w-10 h-10 rounded-full flex items-center justify-center border transition-all active:scale-90 ${
                    currentTrack.isLiked
                      ? isLight
                        ? 'bg-[#15213C] text-white border-[#15213C] shadow-[0_4px_16px_rgba(21,33,60,0.3)]'
                        : 'bg-white text-black border-white shadow-[0_0_20px_rgba(255,255,255,0.4)]'
                      : isLight
                      ? 'bg-zinc-100 text-zinc-500 border-zinc-200 hover:text-[#15213C] hover:bg-zinc-200'
                      : 'bg-white/5 text-white/60 border-white/10 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Heart
                    className={`w-5 h-5 ${
                      currentTrack.isLiked
                        ? isLight
                          ? 'fill-white text-white'
                          : 'fill-black text-black'
                        : ''
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Scrub Timeline */}
            <div className="space-y-1.5">
              <div className="relative h-4 flex items-center group cursor-pointer">
                {/* Background track */}
                <div
                  className={`w-full h-1 rounded-full overflow-hidden ${
                    isLight ? 'bg-zinc-200' : 'bg-white/10'
                  }`}
                >
                  <div
                    className={`h-full rounded-full transition-all duration-75 ${
                      isLight ? 'bg-[#15213C]' : 'bg-white'
                    }`}
                    style={{ width: `${displayProgress * 100}%` }}
                  />
                </div>

                {/* Scrubber thumb */}
                <div
                  className={`absolute w-3.5 h-3.5 rounded-full -translate-x-1/2 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity ${
                    isLight
                      ? 'bg-[#15213C] shadow-[0_2px_8px_rgba(21,33,60,0.4)]'
                      : 'bg-white shadow-md'
                  }`}
                  style={{ left: `${displayProgress * 100}%` }}
                />

                <input
                  type="range"
                  min="0"
                  max={duration || 1}
                  step="0.5"
                  value={displayTime}
                  onMouseDown={() => setIsScrubbing(true)}
                  onTouchStart={() => setIsScrubbing(true)}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    setScrubTime(val);
                  }}
                  onMouseUp={(e) => {
                    setIsScrubbing(false);
                    seekTo(parseFloat((e.target as HTMLInputElement).value));
                  }}
                  onTouchEnd={(e) => {
                    setIsScrubbing(false);
                    seekTo(parseFloat((e.target as HTMLInputElement).value));
                  }}
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                />
              </div>

              <div
                className={`flex justify-between text-[11px] font-mono ${
                  isLight ? 'text-zinc-400' : 'text-white/40'
                }`}
              >
                <span>{formatTime(displayTime)}</span>
                <span>-{formatTime(remainingTime)}</span>
              </div>
            </div>

            {/* Main Player Controls */}
            <div className="flex items-center justify-between pt-1">
              {/* Shuffle */}
              <button
                onClick={toggleShuffle}
                className={`p-2 transition-colors ${
                  isShuffle
                    ? isLight
                      ? 'text-[#15213C]'
                      : 'text-white'
                    : isLight
                    ? 'text-zinc-400 hover:text-zinc-700'
                    : 'text-white/40 hover:text-white/70'
                }`}
              >
                <Shuffle className="w-5 h-5" />
              </button>

              {/* Prev */}
              <button
                onClick={previousTrack}
                className={`w-11 h-11 rounded-full flex items-center justify-center active:scale-95 transition-all ${
                  isLight
                    ? 'text-zinc-700 hover:text-[#15213C] hover:bg-zinc-100'
                    : 'text-white/80 hover:text-white hover:bg-white/5'
                }`}
              >
                <SkipBack className="w-6 h-6 fill-current" />
              </button>

              {/* Play / Pause */}
              <button
                onClick={togglePlayPause}
                className={`w-16 h-16 rounded-full flex items-center justify-center hover:scale-105 active:scale-95 transition-all duration-200 ${
                  isLight
                    ? 'bg-[#15213C] text-white shadow-[0_6px_24px_rgba(21,33,60,0.3)] hover:bg-[#15213C]/95'
                    : 'bg-white text-black shadow-[0_4px_24px_rgba(255,255,255,0.25)]'
                }`}
              >
                {isPlaying ? (
                  <Pause className="w-7 h-7 fill-current" />
                ) : (
                  <Play className="w-7 h-7 fill-current ml-0.5" />
                )}
              </button>

              {/* Next */}
              <button
                onClick={nextTrack}
                className={`w-11 h-11 rounded-full flex items-center justify-center active:scale-95 transition-all ${
                  isLight
                    ? 'text-zinc-700 hover:text-[#15213C] hover:bg-zinc-100'
                    : 'text-white/80 hover:text-white hover:bg-white/5'
                }`}
              >
                <SkipForward className="w-6 h-6 fill-current" />
              </button>

              {/* Repeat */}
              <button
                onClick={cycleRepeatMode}
                className={`p-2 transition-colors ${
                  repeatMode !== 'off'
                    ? isLight
                      ? 'text-[#15213C]'
                      : 'text-white'
                    : isLight
                    ? 'text-zinc-400 hover:text-zinc-700'
                    : 'text-white/40 hover:text-white/70'
                }`}
              >
                {repeatMode === 'one' ? (
                  <Repeat1 className="w-5 h-5" />
                ) : (
                  <Repeat className="w-5 h-5" />
                )}
              </button>
            </div>

            {/* Sub-bar: Karaoke Toggle, Queue & Share */}
            <div
              className={`flex items-center justify-between pt-2 border-t ${
                isLight ? 'border-zinc-200/80' : 'border-white/5'
              }`}
            >
              <button
                onClick={() => toggleLyricsView(!isLyricsViewActive)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                  isLyricsViewActive
                    ? isLight
                      ? 'bg-[#15213C] text-white border-[#15213C] shadow-sm'
                      : 'bg-white text-black border-white shadow-sm'
                    : isLight
                    ? 'bg-zinc-100 text-zinc-700 border-zinc-200 hover:text-[#15213C] hover:bg-zinc-200'
                    : 'bg-white/5 text-white/70 border-white/10 hover:text-white hover:bg-white/10'
                }`}
              >
                <Mic2 className="w-3.5 h-3.5" />
                <span>Karaoke Lyrics</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => toggleQueueSheet(true)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                    isLight
                      ? 'bg-zinc-100 text-zinc-700 border-zinc-200 hover:text-[#15213C] hover:bg-zinc-200'
                      : 'bg-white/5 text-white/70 border-white/10 hover:text-white hover:bg-white/10'
                  }`}
                  title="Queue"
                >
                  <ListMusic className="w-3.5 h-3.5" />
                  <span>Очередь</span>
                </button>

                <button
                  onClick={() => {
                    if (navigator.clipboard) {
                      navigator.clipboard.writeText(`Now listening to ${currentTrack.title} by ${currentTrack.artist} on Otofy`);
                    }
                  }}
                  className={`p-2 rounded-full border transition-colors ${
                    isLight
                      ? 'bg-zinc-100 border-zinc-200 text-zinc-600 hover:text-[#15213C]'
                      : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                  }`}
                  title="Share"
                >
                  <Share2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Floating Sheets */}
        <AddToPlaylistSheet
          isOpen={usePlayerStore.getState().isAddToPlaylistOpen}
          onClose={() => toggleAddToPlaylistSheet(false)}
          track={usePlayerStore.getState().trackForPlaylist}
        />
        <QueueSheet />
      </div>
    </AnimatePresence>
  );
};
