import React, { useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Sliders, RotateCcw } from 'lucide-react';
import { usePlayerStore, EQUALIZER_PRESETS } from '../../store/playerStore';
import { useSettingsStore } from '../../store/settingsStore';
import { EqualizerBand } from '../../core/types';

interface BandSliderProps {
  band: EqualizerBand;
  isLight: boolean;
  onChange: (freq: number, gain: number) => void;
  formatFreq: (freq: number) => string;
}

const BandSlider: React.FC<BandSliderProps> = ({ band, isLight, onChange, formatFreq }) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const calculateGain = useCallback(
    (clientY: number) => {
      const track = trackRef.current;
      if (!track) return;
      const rect = track.getBoundingClientRect();
      const clampedY = Math.max(rect.top, Math.min(rect.bottom, clientY));
      const ratio = (rect.bottom - clampedY) / rect.height; // 0 at bottom, 1 at top
      const rawGain = -12 + ratio * 24;
      const smoothGain = Math.round(rawGain * 10) / 10;
      onChange(band.frequency, smoothGain);
    },
    [band.frequency, onChange]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    calculateGain(e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    calculateGain(e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDragging) {
      setIsDragging(false);
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Safe pointer release
      }
    }
  };

  const handleDoubleClick = () => {
    onChange(band.frequency, 0);
  };

  const percent = Math.max(0, Math.min(100, ((band.gain + 12) / 24) * 100));

  return (
    <div className="flex flex-col items-center min-w-[34px] group select-none">
      {/* Gain dB readout */}
      <span
        className={`text-[10px] font-mono font-medium mb-2 transition-colors ${
          isLight
            ? isDragging
              ? 'text-[#15213C] font-bold'
              : 'text-zinc-600 group-hover:text-[#15213C]'
            : isDragging
            ? 'text-white font-bold'
            : 'text-white/70 group-hover:text-white'
        }`}
      >
        {band.gain > 0 ? `+${band.gain.toFixed(1)}` : band.gain.toFixed(1)}
      </span>

      {/* Smooth Touch/Pointer Vertical Slider Track */}
      <div
        ref={trackRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        title="Drag up/down to adjust, double-click to reset"
        style={{ touchAction: 'none' }}
        className={`relative h-40 w-6 flex items-center justify-center rounded-full cursor-pointer transition-colors ${
          isLight
            ? 'bg-zinc-100 border border-zinc-300/80 shadow-inner'
            : 'bg-white/[0.06] border border-white/10 shadow-inner'
        }`}
      >
        {/* Zero dB reference center line */}
        <div
          className={`absolute top-1/2 left-1 right-1 h-[1.5px] z-10 pointer-events-none rounded-full ${
            isLight ? 'bg-zinc-400/80' : 'bg-white/30'
          }`}
        />

        {/* Active Fill Track */}
        <div
          className={`absolute bottom-0 left-0 right-0 rounded-full pointer-events-none ${
            isLight
              ? 'bg-gradient-to-t from-[#15213C]/10 via-[#15213C]/30 to-[#15213C]'
              : 'bg-gradient-to-t from-white/10 via-white/25 to-white/60'
          } ${isDragging ? 'transition-none' : 'transition-all duration-150'}`}
          style={{ height: `${percent}%` }}
        />

        {/* Tactile Puck / Thumb Handle */}
        <div
          className={`absolute left-1/2 -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full border pointer-events-none z-20 flex items-center justify-center ${
            isLight
              ? 'bg-white border-[#15213C] shadow-[0_2px_8px_rgba(21,33,60,0.35)]'
              : 'bg-[#121218] border-white shadow-[0_2px_10px_rgba(255,255,255,0.4)]'
          } ${isDragging ? 'scale-110 transition-none' : 'transition-transform duration-100'}`}
          style={{ top: `${100 - percent}%` }}
        >
          <div
            className={`w-2 h-2 rounded-full ${
              isLight ? 'bg-[#15213C]' : 'bg-white'
            }`}
          />
        </div>
      </div>

      {/* Frequency label */}
      <span
        onClick={handleDoubleClick}
        className={`text-[11px] font-mono mt-2.5 font-medium cursor-pointer transition-colors ${
          isLight
            ? 'text-zinc-500 group-hover:text-[#15213C]'
            : 'text-white/50 group-hover:text-white/80'
        }`}
      >
        {formatFreq(band.frequency)}
      </span>
    </div>
  );
};

export const EqualizerSheet: React.FC = () => {
  const {
    isEqualizerOpen,
    toggleEqualizer,
    equalizerBands,
    setBandGain,
    currentPreset,
    applyPreset,
    crossfadeSeconds,
    setCrossfade,
  } = usePlayerStore();

  const { theme } = useSettingsStore();
  const isLight = theme === 'light';

  if (!isEqualizerOpen) return null;

  const formatFreq = (freq: number) => {
    if (freq >= 1000) {
      return `${freq / 1000}k`;
    }
    return `${freq}Hz`;
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end justify-center pointer-events-auto">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => toggleEqualizer(false)}
          className={`absolute inset-0 ${
            isLight ? 'bg-[#15213C]/30 backdrop-blur-md' : 'bg-black/80 backdrop-blur-md'
          }`}
        />

        {/* Bottom Sheet */}
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', damping: 28, stiffness: 280 }}
          className={`relative w-full max-w-lg border-t rounded-t-[32px] p-6 pb-10 shadow-2xl flex flex-col max-h-[85vh] overflow-hidden ${
            isLight
              ? 'bg-[#F9F9FB] border-zinc-200 text-[#121214] shadow-[0_-20px_40px_rgba(21,33,60,0.12)]'
              : 'bg-[#08080b] border-white/10 text-white shadow-2xl'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Grab Handle */}
          <div className="flex justify-center mb-4">
            <div
              className={`w-12 h-1 rounded-full cursor-pointer ${
                isLight ? 'bg-zinc-300 hover:bg-zinc-400' : 'bg-white/20 hover:bg-white/40'
              }`}
              onClick={() => toggleEqualizer(false)}
            />
          </div>

          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-8 h-8 rounded-full border flex items-center justify-center ${
                  isLight
                    ? 'bg-white border-zinc-200 text-[#15213C] shadow-xs'
                    : 'bg-white/5 border-white/10 text-white'
                }`}
              >
                <Sliders className="w-4 h-4" />
              </div>
              <div>
                <h3
                  className={`text-base font-semibold tracking-tight ${
                    isLight ? 'text-[#15213C]' : 'text-white'
                  }`}
                >
                  Studio Equalizer
                </h3>
                <p className={`text-xs ${isLight ? 'text-zinc-500' : 'text-white/50'}`}>
                  10-band hardware parametric filter
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => applyPreset('flat')}
                title="Reset to Flat"
                className={`w-8 h-8 rounded-full border flex items-center justify-center transition-colors ${
                  isLight
                    ? 'bg-white hover:bg-zinc-100 border-zinc-200 text-zinc-600 hover:text-[#15213C] shadow-xs'
                    : 'bg-white/5 hover:bg-white/10 border-white/10 text-white/60 hover:text-white'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => toggleEqualizer(false)}
                className={`w-8 h-8 rounded-full border flex items-center justify-center transition-colors ${
                  isLight
                    ? 'bg-white hover:bg-zinc-100 border-zinc-200 text-zinc-600 hover:text-[#15213C] shadow-xs'
                    : 'bg-white/5 hover:bg-white/10 border-white/10 text-white/60 hover:text-white'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Presets Row */}
          <div className="mb-6">
            <span
              className={`text-[11px] font-medium uppercase tracking-wider mb-2 block ${
                isLight ? 'text-zinc-500' : 'text-white/40'
              }`}
            >
              Audio Profile Presets
            </span>
            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              {EQUALIZER_PRESETS.map((preset) => {
                const isActive = currentPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    onClick={() => applyPreset(preset.id)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all duration-200 border ${
                      isActive
                        ? isLight
                          ? 'bg-[#15213C] text-white border-[#15213C] shadow-sm font-semibold'
                          : 'bg-white text-black border-white shadow-sm font-semibold'
                        : isLight
                        ? 'bg-white text-zinc-600 border-zinc-200 hover:border-[#15213C]/30 hover:text-[#15213C] shadow-xs'
                        : 'bg-white/5 text-white/70 border-white/10 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    {preset.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 10-Band Sliders Container */}
          <div
            className={`border rounded-2xl p-4 mb-5 overflow-hidden ${
              isLight
                ? 'bg-white border-zinc-200/90 shadow-sm'
                : 'bg-[#0c0c10]/90 border-white/10'
            }`}
          >
            <div
              className={`flex items-center justify-between text-[10px] mb-2 font-mono ${
                isLight ? 'text-zinc-400' : 'text-white/40'
              }`}
            >
              <span>+12 dB</span>
              <span>0 dB (FLAT)</span>
              <span>-12 dB</span>
            </div>

            <div className="flex justify-between items-center overflow-x-auto py-2 px-1 gap-2 no-scrollbar">
              {equalizerBands.map((band) => (
                <BandSlider
                  key={band.frequency}
                  band={band}
                  isLight={isLight}
                  onChange={setBandGain}
                  formatFreq={formatFreq}
                />
              ))}
            </div>
          </div>

          {/* Crossfade Duration Config */}
          <div
            className={`border rounded-2xl p-3.5 flex items-center justify-between ${
              isLight ? 'bg-white border-zinc-200/90 shadow-xs' : 'bg-white/5 border-white/10'
            }`}
          >
            <div>
              <span
                className={`text-xs font-medium block ${
                  isLight ? 'text-[#15213C]' : 'text-white'
                }`}
              >
                Crossfade Engine
              </span>
              <span className={`text-[11px] ${isLight ? 'text-zinc-500' : 'text-white/40'}`}>
                Smooth gapless track transitions
              </span>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min="0"
                max="10"
                step="0.5"
                value={crossfadeSeconds}
                onChange={(e) => setCrossfade(parseFloat(e.target.value))}
                className={`w-24 ${isLight ? 'accent-[#15213C]' : 'accent-white'}`}
              />
              <span
                className={`text-xs font-mono font-medium min-w-[28px] text-right ${
                  isLight ? 'text-[#15213C]' : 'text-white'
                }`}
              >
                {crossfadeSeconds.toFixed(1)}s
              </span>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
