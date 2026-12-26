import { useState } from 'react';
import { Award, Check } from 'lucide-react';
import { BADGES, SUIT_ACCENTS, getSuitHex } from '../data/worlds';
import type { PlayerProfile } from '../types';
import { soundEngine } from '../utils/audio';

interface ProfileScreenProps {
  profile: PlayerProfile;
  onUpdateProfile: (next: PlayerProfile) => void;
}

export function ProfileScreen({ profile, onUpdateProfile }: ProfileScreenProps) {
  const [callsign, setCallsign] = useState(profile.callsign);
  const [savedNotice, setSavedNotice] = useState(false);

  const suitHex = getSuitHex(profile.suitColorId);
  const clearedCount = Object.values(profile.levelProgress).filter((p) => p.completed).length;

  const saveCallsign = () => {
    const cleaned = callsign.trim() || 'Voyager';
    onUpdateProfile({ ...profile, callsign: cleaned });
    soundEngine.playUiClick();
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <main className="max-w-[1040px] mx-auto px-4 sm:px-6 pt-8 pb-24 md:pb-16 iw-enter">
      <div className="mb-8">
        <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#F4F6F9]">
          Player Profile
        </h1>
        <p className="text-sm text-slate-400 mt-1.5">
          Customize your explorer identity and track progress across every world.
        </p>
      </div>

      {/* Identity Card */}
      <section className="rounded-xl bg-[#121821] border border-white/[0.08] p-6 mb-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-5 flex items-center gap-4">
            <div
              className="w-16 h-16 rounded-full flex items-center justify-center font-display text-2xl font-bold text-[#0B0F14] shrink-0"
              style={{ backgroundColor: suitHex }}
            >
              {profile.callsign.slice(0, 1).toUpperCase()}
            </div>
            <div>
              <h2 className="font-display text-xl font-semibold text-[#F4F6F9]">
                {profile.callsign}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                {clearedCount} levels cleared · {profile.unlockedBadges.length}/8 badges
              </p>
            </div>
          </div>

          <div className="md:col-span-7 flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              maxLength={20}
              value={callsign}
              onChange={(e) => setCallsign(e.target.value)}
              aria-label="Explorer callsign"
              className="flex-1 px-4 py-2.5 text-sm rounded-lg bg-[#0B0F14] border border-white/12 text-[#F4F6F9] focus:outline-none focus:border-[#F59E0B]"
            />
            <button
              type="button"
              onClick={saveCallsign}
              className="px-5 py-2.5 text-sm font-semibold text-[#0B0F14] bg-[#F59E0B] hover:bg-[#FBBF24] rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {savedNotice && <Check className="w-4 h-4" />}
              <span>{savedNotice ? 'Saved' : 'Save Name'}</span>
            </button>
          </div>
        </div>

        <div className="mt-6 pt-6 border-t border-white/[0.06]">
          <p className="text-xs font-medium text-slate-400 mb-3">Suit Accent</p>
          <div className="flex flex-wrap gap-3">
            {SUIT_ACCENTS.map((accent) => {
              const active = profile.suitColorId === accent.id;
              return (
                <button
                  key={accent.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onUpdateProfile({ ...profile, suitColorId: accent.id });
                  }}
                  className={`px-3.5 py-2 rounded-lg border text-xs font-medium inline-flex items-center gap-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-white bg-[#18202C] text-white'
                      : 'border-white/10 bg-[#0B0F14] text-slate-300 hover:border-white/25'
                  }`}
                >
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: accent.hex }} />
                  <span>{accent.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-10">
        {[
          { label: 'Relics Found', value: profile.totalRelics },
          { label: 'Distance Explored', value: `${profile.totalDistanceM} m` },
          { label: 'Puzzles Solved', value: profile.puzzlesSolved },
          { label: 'Multiplayer Runs', value: profile.multiplayerSessions },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl bg-[#121821] border border-white/[0.08] p-5"
          >
            <p className="text-xs text-slate-400">{stat.label}</p>
            <p className="font-display text-2xl font-semibold text-[#F4F6F9] tabular-nums mt-1">
              {stat.value}
            </p>
          </div>
        ))}
      </section>

      {/* Achievements / Badges */}
      <section>
        <h2 className="font-display text-xl font-semibold text-[#F4F6F9] mb-4">
          Milestones & Badges
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {BADGES.map((badge) => {
            const unlocked = profile.unlockedBadges.includes(badge.id);
            return (
              <div
                key={badge.id}
                className={`rounded-xl border p-4 transition-colors ${
                  unlocked
                    ? 'bg-[#121821] border-[#F59E0B]/40'
                    : 'bg-[#0E131B] border-white/[0.06] opacity-65'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <Award
                    className={`w-5 h-5 ${unlocked ? 'text-[#F59E0B]' : 'text-slate-600'}`}
                  />
                  <span className="text-[11px] font-medium text-slate-400">
                    {unlocked ? 'Unlocked' : badge.requirement}
                  </span>
                </div>
                <h3 className="font-display text-sm font-semibold text-[#F4F6F9]">
                  {badge.title}
                </h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">{badge.description}</p>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}
