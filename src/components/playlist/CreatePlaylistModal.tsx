import React, { useState, useRef } from 'react';
import {
  X,
  Upload,
  Music,
  Disc,
  Radio,
  Sparkles,
  Heart,
  Flame,
  Headphones,
  Moon,
  Zap,
  Waves,
  Compass,
  Coffee,
  Volume2,
  Sun,
  Star,
  Smile,
  Check,
} from 'lucide-react';
import { useLibraryStore } from '../../store/libraryStore';
import { useSettingsStore } from '../../store/settingsStore';
import { Track } from '../../core/types';

interface CreatePlaylistModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTrack?: Track | null;
}

const ICON_MAP = {
  Music,
  Disc,
  Radio,
  Sparkles,
  Heart,
  Flame,
  Headphones,
  Moon,
  Zap,
  Waves,
  Compass,
  Coffee,
  Volume2,
  Sun,
  Star,
  Smile,
};

type IconKey = keyof typeof ICON_MAP;

const COLOR_PRESETS = [
  { id: 'obsidian', name: 'Obsidian', color: '#18181b', gradient: 'from-zinc-800 to-zinc-950' },
  { id: 'blue', name: 'Cyber Blue', color: '#2563eb', gradient: 'from-blue-600 to-indigo-950' },
  { id: 'crimson', name: 'Crimson Velvet', color: '#e11d48', gradient: 'from-rose-600 to-red-950' },
  { id: 'emerald', name: 'Emerald Forest', color: '#059669', gradient: 'from-emerald-600 to-teal-950' },
  { id: 'gold', name: 'Royal Gold', color: '#d97706', gradient: 'from-amber-500 to-amber-950' },
  { id: 'neon', name: 'Neon Sunset', color: '#c026d3', gradient: 'from-fuchsia-600 to-purple-950' },
];

export const CreatePlaylistModal: React.FC<CreatePlaylistModalProps> = ({
  isOpen,
  onClose,
  initialTrack,
}) => {
  const { createPlaylist, addTrackToPlaylist } = useLibraryStore();
  const { theme } = useSettingsStore();
  const isLight = theme === 'light';

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedColor, setSelectedColor] = useState(COLOR_PRESETS[0]);
  const [selectedIcon, setSelectedIcon] = useState<IconKey>('Music');
  const [customCover, setCustomCover] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setCustomCover(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCreate = async () => {
    const trimmedName = name.trim() || 'My New Playlist';
    setIsSubmitting(true);

    try {
      const newPl = await createPlaylist(
        trimmedName,
        description.trim(),
        selectedColor.color,
        selectedIcon,
        customCover || ''
      );

      if (initialTrack) {
        await addTrackToPlaylist(newPl.id, initialTrack);
      }

      setName('');
      setDescription('');
      setCustomCover(null);
      onClose();
    } catch (err) {
      console.warn('Failed to create playlist:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const ActiveIconComponent = ICON_MAP[selectedIcon];

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200">
      <div
        className={`w-full max-w-md rounded-t-[32px] sm:rounded-3xl p-6 border shadow-2xl max-h-[90vh] overflow-y-auto no-scrollbar transition-all duration-300 ${
          isLight
            ? 'bg-white border-zinc-200 text-zinc-900 shadow-[0_-10px_40px_rgba(21,33,60,0.15)]'
            : 'bg-[#101015] border-white/15 text-white shadow-2xl'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-2xl flex items-center justify-center bg-gradient-to-br ${selectedColor.gradient} text-white shadow-md`}
            >
              <ActiveIconComponent className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold tracking-tight">Создать плейлист</h2>
              <p className={`text-xs ${isLight ? 'text-zinc-500' : 'text-white/40'}`}>
                Персональная коллекция треков
              </p>
            </div>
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

        {/* Cover Preview & Custom Image Button */}
        <div className="flex items-center gap-4 mb-5">
          <div
            className={`w-24 h-24 rounded-2xl flex items-center justify-center relative overflow-hidden border shadow-lg flex-shrink-0 bg-gradient-to-br ${selectedColor.gradient}`}
          >
            {customCover ? (
              <img src={customCover} alt="Cover Preview" className="w-full h-full object-cover" />
            ) : (
              <ActiveIconComponent className="w-10 h-10 text-white drop-shadow-md" />
            )}

            {customCover && (
              <button
                onClick={() => setCustomCover(null)}
                className="absolute top-1 right-1 p-1 rounded-full bg-black/60 text-white hover:bg-black"
                title="Удалить обложку"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="flex-1">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleImageUpload}
              accept="image/*"
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className={`w-full py-2.5 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                isLight
                  ? 'bg-zinc-100 hover:bg-zinc-200 border-zinc-200 text-zinc-800'
                  : 'bg-white/5 hover:bg-white/10 border-white/10 text-white'
              }`}
            >
              <Upload className="w-4 h-4" />
              <span>{customCover ? 'Заменить изображение' : 'Загрузить обложку'}</span>
            </button>
            <p className={`text-[10px] mt-1.5 leading-tight ${isLight ? 'text-zinc-400' : 'text-white/40'}`}>
              Или используйте палитру и SVG-иконку ниже
            </p>
          </div>
        </div>

        {/* Inputs */}
        <div className="space-y-3 mb-5">
          <div>
            <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-zinc-700' : 'text-white/70'}`}>
              Название плейлиста
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Например: Midnight Drift, Focus..."
              className={`w-full px-3.5 py-2.5 rounded-xl text-sm outline-none border transition-all ${
                isLight
                  ? 'bg-zinc-50 border-zinc-200 focus:border-[#15213C] focus:bg-white text-zinc-900'
                  : 'bg-white/5 border-white/10 focus:border-white/30 focus:bg-white/10 text-white'
              }`}
            />
          </div>

          <div>
            <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-zinc-700' : 'text-white/70'}`}>
              Описание (необязательно)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Краткое описание настроения..."
              className={`w-full px-3.5 py-2 rounded-xl text-xs outline-none border transition-all ${
                isLight
                  ? 'bg-zinc-50 border-zinc-200 focus:border-[#15213C] focus:bg-white text-zinc-900'
                  : 'bg-white/5 border-white/10 focus:border-white/30 focus:bg-white/10 text-white'
              }`}
            />
          </div>
        </div>

        {/* Color Palette Presets */}
        <div className="mb-5">
          <label className={`block text-xs font-semibold mb-2 ${isLight ? 'text-zinc-700' : 'text-white/70'}`}>
            Цветовая палитра
          </label>
          <div className="grid grid-cols-6 gap-2">
            {COLOR_PRESETS.map((preset) => {
              const isSelected = selectedColor.id === preset.id;
              return (
                <button
                  key={preset.id}
                  onClick={() => setSelectedColor(preset)}
                  className={`h-9 rounded-xl flex items-center justify-center bg-gradient-to-br ${preset.gradient} transition-transform ${
                    isSelected ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-black shadow-lg' : 'opacity-80 hover:opacity-100'
                  }`}
                  title={preset.name}
                >
                  {isSelected && <Check className="w-4 h-4 text-white" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* 16 SVG Icons Grid */}
        <div className="mb-6">
          <label className={`block text-xs font-semibold mb-2 ${isLight ? 'text-zinc-700' : 'text-white/70'}`}>
            Иконка атмосферы
          </label>
          <div className="grid grid-cols-8 gap-2">
            {(Object.keys(ICON_MAP) as IconKey[]).map((iconKey) => {
              const IconComp = ICON_MAP[iconKey];
              const isSelected = selectedIcon === iconKey;
              return (
                <button
                  key={iconKey}
                  onClick={() => setSelectedIcon(iconKey)}
                  className={`h-9 rounded-xl flex items-center justify-center border transition-all ${
                    isSelected
                      ? isLight
                        ? 'bg-[#15213C] text-white border-[#15213C] shadow-sm'
                        : 'bg-white text-black border-white shadow-sm'
                      : isLight
                      ? 'bg-zinc-50 border-zinc-200 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
                      : 'bg-white/5 border-white/10 text-white/60 hover:bg-white/10 hover:text-white'
                  }`}
                  title={iconKey}
                >
                  <IconComp className="w-4 h-4" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-3">
          <button
            onClick={onClose}
            className={`flex-1 py-3 rounded-2xl text-xs font-semibold border transition-all ${
              isLight
                ? 'border-zinc-200 text-zinc-700 hover:bg-zinc-100'
                : 'border-white/15 text-white/70 hover:bg-white/10'
            }`}
          >
            Отмена
          </button>
          <button
            onClick={handleCreate}
            disabled={isSubmitting}
            className={`flex-1 py-3 rounded-2xl text-xs font-bold transition-all shadow-lg flex items-center justify-center gap-2 ${
              isLight
                ? 'bg-[#15213C] text-white hover:bg-[#15213C]/90 shadow-[0_4px_16px_rgba(21,33,60,0.25)]'
                : 'bg-white text-black hover:bg-white/90 shadow-[0_4px_20px_rgba(255,255,255,0.25)]'
            }`}
          >
            <span>{isSubmitting ? 'Создание...' : 'Создать плейлист'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
