import { useState } from 'react';
import { ArrowRight, Play, Users } from 'lucide-react';
import { HERO_IMAGE, WORLDS } from '../data/worlds';
import type { PlayerProfile, WorldId } from '../types';
import { WorldIconPlaceholder } from './TopBar';

interface HomeScreenProps {
  profile: PlayerProfile;
  onLaunchWorld: (worldId: WorldId, levelId: string) => void;
  onOpenWorlds: (filterWorld?: WorldId) => void;
  onOpenLobby: () => void;
}

export function HomeScreen({
  profile,
  onLaunchWorld,
  onOpenWorlds,
  onOpenLobby,
}: HomeScreenProps) {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const completedCount = Object.values(profile.levelProgress).filter((p) => p.completed).length;

  return (
    <main className="pb-24 md:pb-16">
      {/* Full-bleed editorial hero spotlight */}
      <section className="relative h-[58vh] min-h-[420px] max-h-[600px] w-full overflow-hidden bg-[#121821]">
        {!failedImages['hero'] ? (
          <img
            src={HERO_IMAGE}
            alt="Aurelia Valley sunlit alpine coast and beacon spire"
            referrerPolicy="no-referrer"
            onError={() => setFailedImages((p) => ({ ...p, hero: true }))}
            className="w-full h-full object-cover object-center"
          />
        ) : (
          <WorldIconPlaceholder title="Aurelia Valley" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F14] via-[#0B0F14]/45 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B0F14]/85 via-[#0B0F14]/30 to-transparent" />

        <div className="absolute inset-0 max-w-[1280px] mx-auto px-4 sm:px-6 flex flex-col justify-end pb-10 sm:pb-14">
          <p className="text-xs sm:text-sm font-medium text-[#F59E0B] mb-2">
            Open World · Adventure · Puzzle · Physics Sandbox · Multiplayer
          </p>
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight text-white max-w-2xl mb-4">
            Step into Infinity World
          </h1>
          <p className="text-sm sm:text-base text-slate-200 max-w-xl leading-relaxed mb-7">
            Welcome back, {profile.callsign}. Explore sunlit ruins, ignite volcanic shrines, align
            prism light beams, test live physics contraptions, or gather with friends in real time.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onLaunchWorld('aurelia', 'aurelia-1')}
              className="px-6 py-3 text-sm font-semibold text-[#0B0F14] bg-[#F59E0B] hover:bg-[#FBBF24] rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Play Aurelia Valley</span>
            </button>
            <button
              type="button"
              onClick={onOpenLobby}
              className="px-5 py-3 text-sm font-medium text-white bg-[#18202C]/90 hover:bg-[#222C3C] border border-white/15 rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Users className="w-4 h-4" />
              <span>Multiplayer Lobby</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenWorlds()}
              className="px-4 py-3 text-sm font-medium text-slate-200 hover:text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Browse Worlds</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Progress strip — clean typographic row, no nested boxes */}
      <section className="border-b border-white/[0.08] bg-[#0E131B]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-5 grid grid-cols-2 md:grid-cols-4 gap-6">
          <div>
            <p className="text-xs text-slate-400">Levels Cleared</p>
            <p className="font-display text-2xl font-semibold text-[#F4F6F9] tabular-nums mt-0.5">
              {completedCount} <span className="text-sm font-normal text-slate-500">/ 15</span>
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Relics Collected</p>
            <p className="font-display text-2xl font-semibold text-[#F4F6F9] tabular-nums mt-0.5">
              {profile.totalRelics}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Distance Explored</p>
            <p className="font-display text-2xl font-semibold text-[#F4F6F9] tabular-nums mt-0.5">
              {profile.totalDistanceM} <span className="text-sm font-normal text-slate-500">m</span>
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Badges Unlocked</p>
            <p className="font-display text-2xl font-semibold text-[#F4F6F9] tabular-nums mt-0.5">
              {profile.unlockedBadges.length}{' '}
              <span className="text-sm font-normal text-slate-500">/ 8</span>
            </p>
          </div>
        </div>
      </section>

      {/* Featured Worlds & Game Modes */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-12">
        <div className="flex items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#F4F6F9]">
              Discover Game Modes
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              Five handcrafted 3D environments with instant launch and responsive touch controls.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenWorlds()}
            className="text-sm font-medium text-[#F59E0B] hover:text-[#FBBF24] whitespace-nowrap shrink-0 cursor-pointer"
          >
            All 15 levels
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {WORLDS.map((world, idx) => {
            const worldCompleted = world.levels.filter(
              (l) => profile.levelProgress[l.id]?.completed,
            ).length;
            const isHeroSpan = idx === 0;

            return (
              <article
                key={world.id}
                className={`group rounded-xl overflow-hidden bg-[#121821] border border-white/[0.08] flex flex-col transition-colors hover:border-white/20 ${
                  isHeroSpan ? 'md:col-span-2 lg:col-span-2' : ''
                }`}
              >
                <div
                  className={`relative overflow-hidden bg-[#18202C] ${
                    isHeroSpan ? 'aspect-[16/8]' : 'aspect-[16/10]'
                  }`}
                >
                  {!failedImages[world.id] ? (
                    <img
                      src={world.image}
                      alt={world.name}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedImages((p) => ({ ...p, [world.id]: true }))}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <WorldIconPlaceholder title={world.name} />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#121821] via-transparent to-transparent" />
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-400 mb-1.5">
                      <span>{world.mode}</span>
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      <span>{world.playerRange}</span>
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      <span className="tabular-nums">{worldCompleted}/3 cleared</span>
                    </p>
                    <h3 className="font-display text-xl font-semibold text-[#F4F6F9]">
                      {world.name}
                    </h3>
                    <p className="text-sm text-slate-400 mt-1.5 leading-relaxed">
                      {world.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        world.id === 'horizon'
                          ? onOpenLobby()
                          : onLaunchWorld(world.id, world.levels[0].id)
                      }
                      className="px-4 py-2 text-sm font-semibold text-[#0B0F14] bg-[#F59E0B] hover:bg-[#FBBF24] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {world.id === 'horizon' ? 'Join Lobby' : 'Launch'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenWorlds(world.id)}
                      className="px-3 py-2 text-sm font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Select Level
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}
