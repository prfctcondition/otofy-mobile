import React, { useState, useEffect } from 'react';
import {
  Sun,
  Moon,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  LogOut,
  Sliders,
  Sparkles,
  Volume2,
  HardDrive,
  Trash2,
  ShieldCheck,
  Disc,
  Radio,
  Music2,
  Key,
  Check,
  ChevronRight,
  Info,
} from 'lucide-react';
import { useSettingsStore, ThemeMode } from '../store/settingsStore';

export const SettingsScreen: React.FC = () => {
  const {
    theme,
    setTheme,
    ytMusicAuth,
    soundcloudAuth,
    connectYtMusic,
    disconnectYtMusic,
    connectSoundcloud,
    disconnectSoundcloud,
    normalizeVolume,
    setNormalizeVolume,
    gaplessPlayback,
    setGaplessPlayback,
    offlineCacheSizeMb,
    refreshCacheSize,
    clearCache,
  } = useSettingsStore();

  useEffect(() => {
    refreshCacheSize();
  }, [refreshCacheSize]);

  const isLight = theme === 'light';

  // Modal / prompt simulation for OAuth connection
  const [activeAuthModal, setActiveAuthModal] = useState<'yt' | 'sc' | null>(null);
  const [tempUsername, setTempUsername] = useState('');
  const [tempToken, setTempToken] = useState('');
  const [isConnecting, setIsConnecting] = useState(false);
  const [cacheClearedToast, setCacheClearedToast] = useState(false);

  const openAuthModal = (service: 'yt' | 'sc') => {
    setActiveAuthModal(service);
    setTempUsername(service === 'yt' ? 'hi-res.listener@google.com' : 'soundcloud_audiophile');
    setTempToken('otofy_oauth_' + Math.random().toString(36).substring(2, 10));
  };

  const handleConnectSubmit = () => {
    setIsConnecting(true);
    setTimeout(() => {
      if (activeAuthModal === 'yt') {
        connectYtMusic(tempUsername || 'ytmusic.user@google.com');
      } else if (activeAuthModal === 'sc') {
        connectSoundcloud(tempUsername || 'sc_waveform_curator');
      }
      setIsConnecting(false);
      setActiveAuthModal(null);
    }, 600);
  };

  const handleClearCache = () => {
    clearCache();
    setCacheClearedToast(true);
    setTimeout(() => setCacheClearedToast(false), 2500);
  };

  return (
    <div
      className={`flex-1 flex flex-col overflow-y-auto px-4 pt-4 pb-32 no-scrollbar transition-colors duration-300 ${
        isLight ? 'bg-[#F9F9FB] text-[#121214]' : 'bg-black text-white'
      }`}
    >
      {/* Header */}
      <div className="mb-4">
        <div className="flex items-center justify-between">
          <span
            className={`text-[11px] font-mono tracking-widest uppercase ${
              isLight ? 'text-zinc-500' : 'text-white/40'
            }`}
          >
            PREFERENCES // 設定
          </span>
          <span
            className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
              isLight
                ? 'bg-zinc-200/70 border-zinc-300 text-zinc-700'
                : 'bg-white/5 border-white/10 text-white/60'
            }`}
          >
            v2.4.0 Mobile
          </span>
        </div>
        <h1
          className={`text-2xl font-bold tracking-tight mt-1 ${
            isLight ? 'text-zinc-900' : 'text-white'
          }`}
        >
          Settings
        </h1>
        <p
          className={`text-xs mt-0.5 ${
            isLight ? 'text-zinc-600' : 'text-white/40'
          }`}
        >
          Appearance, streaming integrations, and audio engine
        </p>
      </div>

      {/* 1. THEME SWITCHER AT THE VERY TOP */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-2 px-1">
          <span
            className={`text-[11px] font-semibold uppercase tracking-wider ${
              isLight ? 'text-zinc-500' : 'text-white/40'
            }`}
          >
            Appearance
          </span>
          <span
            className={`text-[11px] font-mono ${
              isLight ? 'text-zinc-500' : 'text-white/30'
            }`}
          >
            {theme === 'dark' ? 'OLED Dark' : 'Porcelain Light'}
          </span>
        </div>

        <div
          className={`p-1.5 rounded-2xl border transition-colors flex gap-2 ${
            isLight
              ? 'bg-white/90 border-zinc-200/90 shadow-sm'
              : 'bg-[#0E0E14] border-white/10 shadow-inner'
          }`}
        >
          {/* Dark Mode Button */}
          <button
            onClick={() => setTheme('dark')}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-semibold transition-all duration-200 ${
              theme === 'dark'
                ? 'bg-white text-black shadow-md'
                : isLight
                ? 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100/80'
                : 'text-white/50 hover:text-white hover:bg-white/5'
            }`}
          >
            <Moon className="w-4 h-4" />
            <span>Dark (Obsidian)</span>
          </button>

          {/* Light Mode Button */}
          <button
            onClick={() => setTheme('light')}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-semibold transition-all duration-200 ${
              theme === 'light'
                ? 'bg-[#15213C] text-white shadow-md'
                : isLight
                ? 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100/80'
                : 'text-white/50 hover:text-white hover:bg-white/5'
            }`}
          >
            <Sun className="w-4 h-4" />
            <span>Light (Pure Light)</span>
          </button>
        </div>
      </div>

      {/* 2. MUSIC STREAMING SERVICES (YT MUSIC, SOUNDCLOUD PLACEHOLDERS) */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-2 px-1">
          <span
            className={`text-[11px] font-semibold uppercase tracking-wider ${
              isLight ? 'text-zinc-500' : 'text-white/40'
            }`}
          >
            Streaming Providers
          </span>
          <span
            className={`text-[11px] font-mono ${
              isLight ? 'text-zinc-500' : 'text-white/30'
            }`}
          >
            Multi-Source
          </span>
        </div>

        <div className="space-y-3">
          {/* YouTube Music Integration Card */}
          <div
            className={`p-4 rounded-2xl border transition-all duration-200 ${
              isLight
                ? 'bg-white border-zinc-200/90 shadow-sm'
                : 'bg-[#0E0E14] border-white/10'
            }`}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 border ${
                    isLight
                      ? 'bg-red-50 border-red-200 text-red-600'
                      : 'bg-red-500/10 border-red-500/20 text-red-400'
                  }`}
                >
                  <Disc className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3
                      className={`text-sm font-semibold tracking-tight ${
                        isLight ? 'text-zinc-900' : 'text-white'
                      }`}
                    >
                      YouTube Music
                    </h3>
                    {ytMusicAuth.connected ? (
                      <span
                        className={`text-[10px] font-medium px-2 py-0.5 rounded-full flex items-center gap-1 ${
                          isLight
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" /> Connected
                      </span>
                    ) : (
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                          isLight
                            ? 'bg-zinc-100 text-zinc-500'
                            : 'bg-white/5 text-white/40'
                        }`}
                      >
                        Not Linked
                      </span>
                    )}
                  </div>
                  <p
                    className={`text-xs mt-0.5 ${
                      isLight ? 'text-zinc-500' : 'text-white/40'
                    }`}
                  >
                    Official YT Music API & Session cookies sync
                  </p>
                </div>
              </div>
            </div>

            {ytMusicAuth.connected ? (
              <div
                className={`mt-3 pt-3 border-t flex items-center justify-between ${
                  isLight ? 'border-zinc-100' : 'border-white/5'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className={`w-2 h-2 rounded-full ${
                      isLight ? 'bg-emerald-500' : 'bg-emerald-400'
                    }`}
                  />
                  <span
                    className={`text-xs font-mono truncate max-w-[180px] ${
                      isLight ? 'text-zinc-700' : 'text-white/80'
                    }`}
                  >
                    {ytMusicAuth.username}
                  </span>
                </div>
                <button
                  onClick={disconnectYtMusic}
                  className={`text-xs px-2.5 py-1 rounded-lg font-medium transition-colors flex items-center gap-1 ${
                    isLight
                      ? 'text-red-600 hover:bg-red-50'
                      : 'text-red-400 hover:bg-red-500/10'
                  }`}
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Disconnect
                </button>
              </div>
            ) : (
              <div className="mt-3.5">
                <button
                  onClick={() => openAuthModal('yt')}
                  className={`w-full py-2 px-3 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 border ${
                    isLight
                      ? 'bg-[#15213C] text-white hover:bg-[#15213C]/90 border-[#15213C] shadow-sm'
                      : 'bg-white/10 hover:bg-white/15 text-white border-white/15'
                  }`}
                >
                  <Key className="w-3.5 h-3.5" />
                  <span>Connect YouTube Music Account</span>
                </button>
              </div>
            )}
          </div>

          {/* SoundCloud Integration Card */}
          <div
            className={`p-4 rounded-2xl border transition-all duration-200 ${
              isLight
                ? 'bg-white border-zinc-200/90 shadow-sm'
                : 'bg-[#0E0E14] border-white/10'
            }`}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 border ${
                    isLight
                      ? 'bg-orange-50 border-orange-200 text-orange-600'
                      : 'bg-orange-500/10 border-orange-500/20 text-orange-400'
                  }`}
                >
                  <Radio className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3
                      className={`text-sm font-semibold tracking-tight ${
                        isLight ? 'text-zinc-900' : 'text-white'
                      }`}
                    >
                      SoundCloud
                    </h3>
                    {soundcloudAuth.connected ? (
                      <span
                        className={`text-[10px] font-medium px-2 py-0.5 rounded-full flex items-center gap-1 ${
                          isLight
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" /> Connected
                      </span>
                    ) : (
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                          isLight
                            ? 'bg-zinc-100 text-zinc-500'
                            : 'bg-white/5 text-white/40'
                        }`}
                      >
                        Not Linked
                      </span>
                    )}
                  </div>
                  <p
                    className={`text-xs mt-0.5 ${
                      isLight ? 'text-zinc-500' : 'text-white/40'
                    }`}
                  >
                    SoundCloud Go+ token & DJ mixes stream
                  </p>
                </div>
              </div>
            </div>

            {soundcloudAuth.connected ? (
              <div
                className={`mt-3 pt-3 border-t flex items-center justify-between ${
                  isLight ? 'border-zinc-100' : 'border-white/5'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className={`w-2 h-2 rounded-full ${
                      isLight ? 'bg-emerald-500' : 'bg-emerald-400'
                    }`}
                  />
                  <span
                    className={`text-xs font-mono truncate max-w-[180px] ${
                      isLight ? 'text-zinc-700' : 'text-white/80'
                    }`}
                  >
                    {soundcloudAuth.username}
                  </span>
                </div>
                <button
                  onClick={disconnectSoundcloud}
                  className={`text-xs px-2.5 py-1 rounded-lg font-medium transition-colors flex items-center gap-1 ${
                    isLight
                      ? 'text-red-600 hover:bg-red-50'
                      : 'text-red-400 hover:bg-red-500/10'
                  }`}
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Disconnect
                </button>
              </div>
            ) : (
              <div className="mt-3.5">
                <button
                  onClick={() => openAuthModal('sc')}
                  className={`w-full py-2 px-3 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 border ${
                    isLight
                      ? 'bg-[#15213C] text-white hover:bg-[#15213C]/90 border-[#15213C] shadow-sm'
                      : 'bg-white/10 hover:bg-white/15 text-white border-white/15'
                  }`}
                >
                  <Key className="w-3.5 h-3.5" />
                  <span>Connect SoundCloud Account</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. AUDIO ENGINE */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-2 px-1">
          <span
            className={`text-[11px] font-semibold uppercase tracking-wider ${
              isLight ? 'text-zinc-500' : 'text-white/40'
            }`}
          >
            Audio Engine
          </span>
          <span
            className={`text-[11px] font-mono ${
              isLight ? 'text-zinc-500' : 'text-white/30'
            }`}
          >
            WebAudio DSP
          </span>
        </div>

        <div
          className={`p-4 rounded-2xl border transition-all space-y-4 ${
            isLight
              ? 'bg-white border-zinc-200/90 shadow-sm'
              : 'bg-[#0E0E14] border-white/10'
          }`}
        >
          {/* Toggle Switches */}
          <div className="flex items-center justify-between">
            <div>
              <div
                className={`text-xs font-semibold ${
                  isLight ? 'text-zinc-800' : 'text-white/90'
                }`}
              >
                Volume Normalization (ReplayGain)
              </div>
              <div
                className={`text-[11px] ${
                  isLight ? 'text-zinc-500' : 'text-white/40'
                }`}
              >
                Maintain equal loudness across YT & SC tracks
              </div>
            </div>
            <button
              onClick={() => setNormalizeVolume(!normalizeVolume)}
              className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${
                normalizeVolume
                  ? isLight
                    ? 'bg-[#15213C]'
                    : 'bg-white'
                  : isLight
                  ? 'bg-zinc-200'
                  : 'bg-white/15'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full shadow-md transition-transform ${
                  normalizeVolume
                    ? isLight
                      ? 'translate-x-5 bg-white'
                      : 'translate-x-5 bg-black'
                    : 'translate-x-0 bg-white'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div
                className={`text-xs font-semibold ${
                  isLight ? 'text-zinc-800' : 'text-white/90'
                }`}
              >
                Gapless Playback
              </div>
              <div
                className={`text-[11px] ${
                  isLight ? 'text-zinc-500' : 'text-white/40'
                }`}
              >
                Seamless transition without micro-silence
              </div>
            </div>
            <button
              onClick={() => setGaplessPlayback(!gaplessPlayback)}
              className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${
                gaplessPlayback
                  ? isLight
                    ? 'bg-[#15213C]'
                    : 'bg-white'
                  : isLight
                  ? 'bg-zinc-200'
                  : 'bg-white/15'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full shadow-md transition-transform ${
                  gaplessPlayback
                    ? isLight
                      ? 'translate-x-5 bg-white'
                      : 'translate-x-5 bg-black'
                    : 'translate-x-0 bg-white'
                }`}
              />
            </button>
          </div>
        </div>
      </div>

      {/* 4. STORAGE & OFFLINE CACHE */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-2 px-1">
          <span
            className={`text-[11px] font-semibold uppercase tracking-wider ${
              isLight ? 'text-zinc-500' : 'text-white/40'
            }`}
          >
            Offline Cache
          </span>
          <span
            className={`text-[11px] font-mono ${
              isLight ? 'text-zinc-500' : 'text-white/30'
            }`}
          >
            Local Cache
          </span>
        </div>

        <div
          className={`p-4 rounded-2xl border transition-all flex items-center justify-between ${
            isLight
              ? 'bg-white border-zinc-200/90 shadow-sm'
              : 'bg-[#0E0E14] border-white/10'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
                isLight
                  ? 'bg-zinc-100 border-zinc-200 text-zinc-700'
                  : 'bg-white/5 border-white/10 text-white/60'
              }`}
            >
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <div
                className={`text-xs font-semibold ${
                  isLight ? 'text-zinc-900' : 'text-white'
                }`}
              >
                Local Audio Cache
              </div>
              <div
                className={`text-[11px] font-mono ${
                  isLight ? 'text-zinc-500' : 'text-white/40'
                }`}
              >
                {offlineCacheSizeMb > 0
                  ? offlineCacheSizeMb < 0.1
                    ? `${(offlineCacheSizeMb * 1024).toFixed(1)} KB cached`
                    : `${offlineCacheSizeMb.toFixed(2)} MB cached`
                  : 'Cache is empty'}
              </div>
            </div>
          </div>

          <button
            onClick={handleClearCache}
            disabled={offlineCacheSizeMb === 0}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium border flex items-center gap-1.5 transition-all ${
              offlineCacheSizeMb === 0
                ? 'opacity-40 cursor-not-allowed border-transparent'
                : isLight
                ? 'text-red-600 border-red-200 hover:bg-red-50'
                : 'text-red-400 border-red-500/20 hover:bg-red-500/10'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear
          </button>
        </div>

        {cacheClearedToast && (
          <p
            className={`text-[11px] text-center mt-2 font-mono animate-fade-in ${
              isLight ? 'text-emerald-600' : 'text-emerald-400'
            }`}
          >
            ✓ Offline audio cache successfully purged
          </p>
        )}
      </div>

      {/* 5. ABOUT OTOFY */}
      <div
        className={`p-4 rounded-2xl border text-center transition-all ${
          isLight
            ? 'bg-zinc-100/70 border-zinc-200 text-zinc-600'
            : 'bg-white/[0.02] border-white/5 text-white/40'
        }`}
      >
        <div className="flex items-center justify-center gap-2 mb-1">
          <span
            className={`text-xs font-bold tracking-tight ${
              isLight ? 'text-zinc-900' : 'text-white'
            }`}
          >
            Otofy Mobile
          </span>
          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-white/10">
            OSS
          </span>
        </div>
        <p className="text-[11px] leading-relaxed">
          Autonomous multi-source lossless bitstream music client. Ad-free, no telemetry, direct CDN resolution.
        </p>
      </div>

      {/* AUTHENTICATION SIMULATION MODAL */}
      {activeAuthModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-end sm:items-center justify-center p-4">
          <div
            className={`w-full max-w-sm rounded-3xl p-5 border shadow-2xl animate-in fade-in zoom-in-95 duration-200 ${
              isLight
                ? 'bg-white border-zinc-200 text-zinc-900'
                : 'bg-[#121218] border-white/15 text-white'
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                    activeAuthModal === 'yt'
                      ? 'bg-red-500/10 text-red-500'
                      : 'bg-orange-500/10 text-orange-500'
                  }`}
                >
                  <Key className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold">
                  {activeAuthModal === 'yt' ? 'YouTube Music Login' : 'SoundCloud Auth'}
                </h3>
              </div>
              <button
                onClick={() => setActiveAuthModal(null)}
                className={`text-xs px-2 py-1 rounded-md ${
                  isLight ? 'text-zinc-500 hover:bg-zinc-100' : 'text-white/50 hover:bg-white/10'
                }`}
              >
                Cancel
              </button>
            </div>

            <p
              className={`text-xs mb-4 ${
                isLight ? 'text-zinc-600' : 'text-white/60'
              }`}
            >
              Sign in or enter session token to synchronize personal playlists, likes, and bypass guest rate-limits.
            </p>

            <div className="space-y-3 mb-5">
              <div>
                <label
                  className={`block text-[11px] font-semibold mb-1 ${
                    isLight ? 'text-zinc-700' : 'text-white/70'
                  }`}
                >
                  Account / Email Identifier
                </label>
                <input
                  type="text"
                  value={tempUsername}
                  onChange={(e) => setTempUsername(e.target.value)}
                  placeholder="user@provider.com"
                  className={`w-full px-3 py-2 rounded-xl text-xs outline-none border transition-colors ${
                    isLight
                      ? 'bg-zinc-50 border-zinc-300 focus:border-zinc-800 text-zinc-900'
                      : 'bg-black/50 border-white/15 focus:border-white/40 text-white'
                  }`}
                />
              </div>

              <div>
                <label
                  className={`block text-[11px] font-semibold mb-1 ${
                    isLight ? 'text-zinc-700' : 'text-white/70'
                  }`}
                >
                  OAuth Token / Cookie Hash
                </label>
                <input
                  type="password"
                  value={tempToken}
                  onChange={(e) => setTempToken(e.target.value)}
                  placeholder="oauth2_session_hash..."
                  className={`w-full px-3 py-2 rounded-xl text-xs font-mono outline-none border transition-colors ${
                    isLight
                      ? 'bg-zinc-50 border-zinc-300 focus:border-zinc-800 text-zinc-900'
                      : 'bg-black/50 border-white/15 focus:border-white/40 text-white'
                  }`}
                />
              </div>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => setActiveAuthModal(null)}
                className={`flex-1 py-2.5 rounded-xl text-xs font-medium border ${
                  isLight
                    ? 'border-zinc-300 text-zinc-700 hover:bg-zinc-100'
                    : 'border-white/15 text-white/70 hover:bg-white/10'
                }`}
              >
                Cancel
              </button>
              <button
                onClick={handleConnectSubmit}
                disabled={isConnecting}
                className={`flex-1 py-2.5 rounded-xl text-xs font-semibold shadow-md transition-all flex items-center justify-center gap-1.5 ${
                  isLight
                    ? 'bg-[#15213C] text-white hover:bg-[#15213C]/90 shadow-[0_4px_14px_rgba(21,33,60,0.25)]'
                    : 'bg-white text-black hover:bg-zinc-200'
                }`}
              >
                {isConnecting ? (
                  <span className="animate-pulse">Authenticating...</span>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Authorize</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
