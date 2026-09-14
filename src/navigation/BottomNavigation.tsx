import React from 'react';
import { Compass, Search, Library, Settings } from 'lucide-react';
import { useSettingsStore } from '../store/settingsStore';

export type TabType = 'discover' | 'search' | 'library' | 'settings';

interface BottomNavigationProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
}

export const BottomNavigation: React.FC<BottomNavigationProps> = ({
  activeTab,
  onTabChange,
}) => {
  const { theme } = useSettingsStore();
  const isLight = theme === 'light';

  const tabs: { id: TabType; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'discover', label: 'Discover', icon: Compass },
    { id: 'search', label: 'Search', icon: Search },
    { id: 'library', label: 'Library', icon: Library },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <nav
      className={`w-full backdrop-blur-2xl border-t px-3 py-2 z-20 flex justify-around items-center transition-colors duration-200 ${
        isLight
          ? 'bg-white/90 border-zinc-200/90 shadow-[0_-4px_20px_rgba(0,0,0,0.04)]'
          : 'bg-[#08080b]/90 border-white/10'
      }`}
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;

        return (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            className={`flex flex-col items-center justify-center py-1 px-3 rounded-xl transition-all duration-200 ${
              isActive
                ? isLight
                  ? 'text-[#15213C] font-semibold'
                  : 'text-white font-semibold'
                : isLight
                ? 'text-zinc-400 hover:text-[#15213C]'
                : 'text-white/40 hover:text-white/70'
            }`}
          >
            <div className="relative">
              <Icon
                className={`w-5 h-5 transition-transform duration-200 ${
                  isActive ? 'scale-110' : 'scale-100'
                }`}
              />
              {isActive && (
                <div
                  className={`absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full ${
                    isLight
                      ? 'bg-[#15213C] shadow-[0_0_8px_rgba(21,33,60,0.6)]'
                      : 'bg-white shadow-[0_0_8px_white]'
                  }`}
                />
              )}
            </div>
            <span
              className={`text-[10px] mt-1 tracking-tight transition-colors ${
                isActive
                  ? isLight
                    ? 'text-[#15213C] font-bold'
                    : 'text-white font-semibold'
                  : isLight
                  ? 'text-zinc-500'
                  : 'text-white/40'
              }`}
            >
              {tab.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
};

