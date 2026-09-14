import React, { useState, useEffect } from 'react';
import { PhoneFrame } from './components/common/PhoneFrame';
import { BottomNavigation, TabType } from './navigation/BottomNavigation';
import { DockPlayer } from './components/player/DockPlayer';
import { NowPlayingModal } from './components/player/NowPlayingModal';
import { EqualizerSheet } from './components/equalizer/EqualizerSheet';
import { DiscoverScreen } from './screens/DiscoverScreen';
import { SearchScreen } from './screens/SearchScreen';
import { LibraryScreen } from './screens/LibraryScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { usePlayerStore } from './store/playerStore';
import { useSettingsStore } from './store/settingsStore';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabType>('discover');
  const { initializePlayer } = usePlayerStore();
  const { theme } = useSettingsStore();
  const isLight = theme === 'light';

  useEffect(() => {
    initializePlayer();
  }, [initializePlayer]);

  return (
    <PhoneFrame>
      <div
        className={`flex-1 flex flex-col relative overflow-hidden transition-colors duration-300 ${
          isLight ? 'bg-[#F9F9FB] text-[#121214]' : 'bg-black text-white'
        }`}
      >
        {/* Active Screen */}
        <main className="flex-1 flex flex-col overflow-hidden relative">
          {activeTab === 'discover' && (
            <DiscoverScreen
              onOpenSettings={() => setActiveTab('settings')}
              onNavigate={(tab) => setActiveTab(tab)}
            />
          )}
          {activeTab === 'search' && <SearchScreen />}
          {activeTab === 'library' && <LibraryScreen />}
          {activeTab === 'settings' && <SettingsScreen />}
        </main>

        {/* Floating Dock Player (Island above TabBar) */}
        <DockPlayer />

        {/* Glassmorphic Bottom Navigation */}
        <BottomNavigation activeTab={activeTab} onTabChange={setActiveTab} />

        {/* Fullscreen Now Playing Modal with Swipe-to-Dismiss */}
        <NowPlayingModal />

        {/* 10-Band Studio Equalizer Bottom Sheet */}
        <EqualizerSheet />
      </div>
    </PhoneFrame>
  );
}


