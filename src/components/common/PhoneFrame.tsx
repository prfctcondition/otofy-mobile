import React, { useState, useEffect } from 'react';
import { Wifi, BatteryMedium, Smartphone, Maximize2, Minimize2 } from 'lucide-react';

interface PhoneFrameProps {
  children: React.ReactNode;
}

export const PhoneFrame: React.FC<PhoneFrameProps> = ({ children }) => {
  const [time, setTime] = useState('00:00');
  const [isFramed, setIsFramed] = useState(false);
  const [isNative, setIsNative] = useState(false);

  useEffect(() => {
    // Detect Capacitor Native Android / iOS platform
    const native = typeof window !== 'undefined' && Boolean((window as any).Capacitor?.isNativePlatform?.());
    setIsNative(native);
    // Only frame on wide desktop viewports by default
    if (!native && typeof window !== 'undefined' && window.innerWidth >= 768) {
      setIsFramed(true);
    }

    const updateTime = () => {
      const now = new Date();
      const h = now.getHours().toString().padStart(2, '0');
      const m = now.getMinutes().toString().padStart(2, '0');
      setTime(`${h}:${m}`);
    };
    updateTime();
    const timer = setInterval(updateTime, 10000);
    return () => clearInterval(timer);
  }, []);

  // If running on a native Android device or fullscreen, render full-screen view
  if (isNative || !isFramed) {
    return (
      <div className="h-screen w-screen bg-black overflow-hidden flex flex-col relative">
        {/* Top desktop-only toggle when in wide browser */}
        {!isNative && (
          <div className="hidden sm:flex items-center gap-2 absolute top-2 right-2 z-50 bg-[#0c0c10]/90 border border-white/10 px-2.5 py-1 rounded-full backdrop-blur-xl">
            <button
              onClick={() => setIsFramed(true)}
              className="text-white/60 hover:text-white text-xs flex items-center gap-1.5"
            >
              <Smartphone className="w-3.5 h-3.5" /> Frame
            </button>
          </div>
        )}
        <div className="flex-1 flex flex-col relative overflow-hidden bg-black pt-safe pb-safe">
          {children}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-[#000000] flex flex-col items-center justify-center relative overflow-hidden">
      {/* Background ambient lighting */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-white/[0.02] rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-white/[0.015] rounded-full blur-3xl pointer-events-none" />

      {/* Top Device Switcher Controls for Web Preview */}
      <div className="hidden sm:flex items-center gap-3 absolute top-3 right-4 z-50 bg-[#0c0c10]/90 border border-white/10 px-3 py-1.5 rounded-full backdrop-blur-xl shadow-lg">
        <span className="text-[10px] font-mono text-white/50 flex items-center gap-1.5">
          <Smartphone className="w-3.5 h-3.5 text-white/70" />
          Otofy Mobile Simulator
        </span>
        <button
          onClick={() => setIsFramed(false)}
          className="text-white/60 hover:text-white p-1 transition-colors"
          title="Full Viewport"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Smartphone Chassis Container */}
      <div className="w-full transition-all duration-300 relative flex flex-col bg-black overflow-hidden sm:max-w-[400px] sm:h-[844px] sm:max-h-[96vh] sm:rounded-[50px] sm:border-[8px] sm:border-[#1c1c22] sm:shadow-[0_25px_70px_rgba(0,0,0,0.9),0_0_0_1px_rgba(255,255,255,0.12)]">
        {/* Status Bar */}
        <div className="w-full pt-3 px-7 pb-1 flex items-center justify-between z-30 select-none flex-shrink-0 text-white">
          <span className="text-xs font-semibold tracking-tight">{time}</span>

          {/* Dynamic Island / Camera Notch Pill */}
          <div className="w-24 h-6 bg-black rounded-full border border-white/10 flex items-center justify-between px-2.5 shadow-inner">
            <div className="w-2 h-2 rounded-full bg-[#18181f] border border-white/10" />
            <div className="w-2.5 h-2.5 rounded-full bg-[#0a0a0f] border border-white/20 flex items-center justify-center">
              <div className="w-1 h-1 rounded-full bg-blue-900/40" />
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-white/80">
            <Wifi className="w-3.5 h-3.5" />
            <BatteryMedium className="w-4 h-4" />
          </div>
        </div>

        {/* Inner Phone Content */}
        <div className="flex-1 flex flex-col relative overflow-hidden bg-black">
          {children}
        </div>

        {/* Bottom Home Indicator Bar */}
        <div className="w-full pb-2 pt-1 flex justify-center z-30 flex-shrink-0 bg-transparent pointer-events-none">
          <div className="w-32 h-1 bg-white/30 rounded-full" />
        </div>
      </div>
    </div>
  );
};
