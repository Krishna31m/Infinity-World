import { useState } from 'react';
import { Play, Star, Users } from 'lucide-react';
import { WORLDS } from '../data/worlds';
import type { PlayerProfile, WorldId } from '../types';
import { formatTime } from '../utils/storage';
import { WorldIconPlaceholder } from './TopBar';

interface WorldsScreenProps {
  profile: PlayerProfile;
  initialWorldId?: WorldId;
  onLaunchLevel: (worldId: WorldId, levelId: string) => void;
  onOpenLobby: (worldId: WorldId, levelId: string) => void;
}

export function WorldsScreen({
  profile,
  initialWorldId,
  onLaunchLevel,
  onOpenLobby,
}: WorldsScreenProps) {
  const [selectedWorldId, setSelectedWorldId] = useState<WorldId>(initialWorldId ?? 'aurelia');
  const [imgErr, setImgErr] = useState<Record<string, boolean>>({});
  const world = WORLDS.find((w) => w.id === selectedWorldId) ?? WORLDS[0];

  return (
    <main className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-8 pb-24 md:pb-16 iw-enter">
      <div className="mb-8">
        <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#F4F6F9]">
          Worlds & Levels
        </h1>
        <p className="text-sm text-slate-400 mt-1.5">
          Choose an environment and stage to launch solo or open a synchronized squad lobby.
        </p>
      </div>

      {/* Interactive segmented world switcher */}
      <div className="flex items-center gap-1.5 p-1 bg-[#121821] border border-white/[0.08] rounded-xl overflow-x-auto mb-8">
        {WORLDS.map((w) => {
          const active = w.id === world.id;
          return (
            <button
              key={w.id}
              type="button"
              onClick={() => setSelectedWorldId(w.id)}
              className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#F59E0B] text-[#0B0F14] font-semibold'
                  : 'text-slate-300 hover:text-white hover:bg-white/[0.05]'
              }`}
            >
              {w.name}
            </button>
          );
        })}
      </div>

      {/* Selected world showcase banner */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch mb-10">
        <div className="lg:col-span-7 relative rounded-xl overflow-hidden bg-[#121821] border border-white/[0.08] aspect-[16/9] lg:aspect-auto lg:min-h-[320px]">
          {!imgErr[world.id] ? (
            <img
              src={world.image}
              alt={world.name}
              referrerPolicy="no-referrer"
              onError={() => setImgErr((p) => ({ ...p, [world.id]: true }))}
              className="w-full h-full object-cover"
            />
          ) : (
            <WorldIconPlaceholder title={world.name} />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F14]/80 via-transparent to-transparent" />
        </div>

        <div className="lg:col-span-5 rounded-xl bg-[#121821] border border-white/[0.08] p-6 flex flex-col justify-between">
          <div>
            <p className="text-xs text-[#F59E0B] font-medium mb-2">
              {world.mode} · {world.environmentTag} · {world.playerRange}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#F4F6F9] mb-3">
              {world.name}
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">{world.description}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-6">
            <button
              type="button"
              onClick={() => onLaunchLevel(world.id, world.levels[0].id)}
              className="px-5 py-2.5 text-sm font-semibold text-[#0B0F14] bg-[#F59E0B] hover:bg-[#FBBF24] rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Play Stage 1</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenLobby(world.id, world.levels[0].id)}
              className="px-4 py-2.5 text-sm font-medium text-slate-200 hover:text-white border border-white/12 rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Users className="w-4 h-4" />
              <span>Play Co-op</span>
            </button>
          </div>
        </div>
      </section>

      {/* Level selection grid */}
      <h3 className="font-display text-xl font-semibold text-[#F4F6F9] mb-4">
        Select Level
      </h3>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {world.levels.map((lvl) => {
          const prog = profile.levelProgress[lvl.id];
          const stars = prog?.stars ?? 0;
          return (
            <div
              key={lvl.id}
              className="rounded-xl bg-[#121821] border border-white/[0.08] p-5 flex flex-col justify-between gap-5 hover:border-white/20 transition-colors"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs text-slate-400 font-medium">
                    Stage {lvl.index} · Par {formatTime(lvl.parTimeSec)}
                  </span>
                  <div className="flex items-center gap-0.5" aria-label={`${stars} of 3 stars`}>
                    {[1, 2, 3].map((n) => (
                      <Star
                        key={n}
                        className={`w-3.5 h-3.5 ${
                          n <= stars ? 'text-[#F59E0B] fill-[#F59E0B]' : 'text-slate-600'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <h4 className="font-display text-lg font-semibold text-[#F4F6F9]">
                  {lvl.title}
                </h4>
                <p className="text-sm text-slate-400 mt-1.5 leading-relaxed">{lvl.summary}</p>
                <p className="text-xs text-slate-300 mt-3">
                  Objective: {lvl.objectiveLabel} ({lvl.targetCount})
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 pt-3 border-t border-white/[0.06]">
                <div className="text-xs text-slate-400 tabular-nums">
                  {prog?.completed ? (
                    <>
                      Best {formatTime(prog.bestTimeSec ?? 0)} · {prog.bestScore} pts
                    </>
                  ) : (
                    'Not yet cleared'
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onLaunchLevel(world.id, lvl.id)}
                  className="px-4 py-1.5 text-sm font-semibold text-[#0B0F14] bg-[#F59E0B] hover:bg-[#FBBF24] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {prog?.completed ? 'Replay' : 'Play'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </main>
  );
}
