import { Compass, Globe2, Home, Settings, User, Users } from 'lucide-react';
import type { AppScreen } from '../types';

interface TopBarProps {
  activeScreen: AppScreen;
  onNavigate: (screen: AppScreen) => void;
  onQuickPlay: () => void;
}

const NAV_ITEMS: Array<{ id: AppScreen; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'worlds', label: 'Worlds', icon: Compass },
  { id: 'lobby', label: 'Multiplayer', icon: Users },
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function TopBar({ activeScreen, onNavigate, onQuickPlay }: TopBarProps) {
  return (
    <>
      <header className="sticky top-0 z-30 h-16 bg-[#0B0F14]/95 border-b border-white/[0.08]">
        <div className="max-w-[1280px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="font-display text-lg font-semibold tracking-tight text-[#F4F6F9] hover:text-[#F59E0B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Infinity World
          </button>

          {/* Zone 2: Concise single-line navigation links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {NAV_ITEMS.map((item) => {
              const active = activeScreen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b ${
                    active
                      ? 'text-[#F4F6F9] border-[#F59E0B]'
                      : 'text-slate-400 border-transparent hover:text-[#F4F6F9]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onQuickPlay}
              className="px-5 py-2 text-sm font-semibold text-[#0B0F14] bg-[#F59E0B] hover:bg-[#FBBF24] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Play Now
            </button>
          </div>
        </div>
      </header>

      {/* Mobile bottom tab navigation (<= 10% viewport height) */}
      <nav
        aria-label="Primary navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-[#0B0F14]/95 border-t border-white/[0.08] flex items-center justify-around px-2 pb-[env(safe-area-inset-bottom)]"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeScreen === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`flex flex-col items-center justify-center gap-1 min-w-[56px] min-h-[44px] text-[11px] font-medium transition-colors cursor-pointer ${
                active ? 'text-[#F59E0B]' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-4.5 h-4.5" strokeWidth={1.8} />
              <span className="whitespace-nowrap">{item.id === 'lobby' ? 'Co-op' : item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}

export function WorldIconPlaceholder({ title }: { title: string }) {
  return (
    <div className="w-full h-full flex flex-col items-center justify-center bg-[#121821] text-slate-400 gap-2">
      <Globe2 className="w-8 h-8 text-[#F59E0B]/70" />
      <span className="text-xs font-medium">{title}</span>
    </div>
  );
}
