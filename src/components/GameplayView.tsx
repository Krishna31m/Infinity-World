import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Camera,
  ChevronDown,
  ChevronUp,
  Compass,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Star,
  Trash2,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { InfinityWorldEngine } from '../engine/InfinityWorldEngine';
import { getSuitHex, getWorldById } from '../data/worlds';
import type {
  GameSettings,
  HudSnapshot,
  PlayerProfile,
  RoomState,
  SandboxPropType,
  WorldId,
} from '../types';
import { formatTime } from '../utils/storage';
import { mpClient } from '../utils/multiplayerClient';
import { soundEngine } from '../utils/audio';

interface GameplayViewProps {
  worldId: WorldId;
  levelId: string;
  profile: PlayerProfile;
  settings: GameSettings;
  activeRoom: RoomState | null;
  mpClientId: string | null;
  onUpdateSettings: (next: GameSettings) => void;
  onVictoryRecord: (summary: {
    worldId: WorldId;
    levelId: string;
    score: number;
    elapsedSec: number;
    stars: number;
    relicsCollected: number;
    distanceM: number;
  }) => void;
  onExit: () => void;
  onSwitchLevel: (worldId: WorldId, levelId: string) => void;
}

export function GameplayView({
  worldId,
  levelId,
  profile,
  settings,
  activeRoom,
  mpClientId,
  onUpdateSettings,
  onVictoryRecord,
  onExit,
  onSwitchLevel,
}: GameplayViewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<InfinityWorldEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [paused, setPaused] = useState(false);
  const [victoryInfo, setVictoryInfo] = useState<{
    score: number;
    elapsedSec: number;
    stars: number;
  } | null>(null);
  const [dockOpen, setDockOpen] = useState(worldId === 'kinetic');
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  // Virtual joystick visual state
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });
  const joyPointerId = useRef<number | null>(null);

  const world = getWorldById(worldId);
  const levelIdx = world.levels.findIndex((l) => l.id === levelId);
  const nextLevel = levelIdx >= 0 && levelIdx < world.levels.length - 1 ? world.levels[levelIdx + 1] : null;
  const suitHex = getSuitHex(profile.suitColorId);

  const onVictoryRef = useRef(onVictoryRecord);
  onVictoryRef.current = onVictoryRecord;

  useEffect(() => {
    const coarse = window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    setIsTouchDevice(Boolean(coarse));
  }, []);

  // Mount Three.js engine once per session
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new InfinityWorldEngine(container, {
      worldId,
      levelId,
      suitHex,
      settings,
      preCollectedIds: activeRoom?.collectedIds,
      callbacks: {
        onHudUpdate: (snap) => setHud(snap),
        onVictory: (summary) => {
          setVictoryInfo({
            score: summary.score,
            elapsedSec: summary.elapsedSec,
            stars: summary.stars,
          });
          onVictoryRef.current(summary);
        },
        onPlayerMove: activeRoom
          ? (x, y, z, yaw, speed) => mpClient.sendMove(x, y, z, yaw, speed)
          : undefined,
        onRelicCollectShared: activeRoom
          ? (relicId) => mpClient.collectRelic(relicId)
          : undefined,
        onSandboxSpawnShared: activeRoom
          ? (propType, x, y, z, vx, vy, vz) => mpClient.spawnSandbox(propType, x, y, z, vx, vy, vz)
          : undefined,
        onPulseShared: activeRoom
          ? (x, y, z) => {
              mpClient.sendPing();
              mpClient.pulseSandbox(x, y, z);
            }
          : undefined,
      },
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // Intentionally rebuild only when switching world/level
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [worldId, levelId]);

  // Live settings sync without resetting canvas
  useEffect(() => {
    engineRef.current?.updateSettings(settings);
  }, [settings]);

  // Live suit color sync
  useEffect(() => {
    engineRef.current?.setSuitHex(suitHex);
  }, [suitHex]);

  // Escape key pause toggle
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && !victoryInfo) {
        setPaused((prev) => {
          const next = !prev;
          engineRef.current?.setPaused(next);
          return next;
        });
      }
      if (e.code === 'KeyH') {
        setDockOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [victoryInfo]);

  // Sync multiplayer remote avatars into Three.js engine
  useEffect(() => {
    if (activeRoom && engineRef.current) {
      engineRef.current.syncRemotePlayers(activeRoom.players, mpClientId);
    }
  }, [activeRoom, mpClientId]);

  useEffect(() => {
    if (!activeRoom) return;
    mpClient.setGameHandlers({
      onPlayerMoved: (d) => engineRef.current?.updateRemotePosition(d.id, d.x, d.y, d.z, d.yaw, d.speed),
      onPlayerPinged: (d) =>
        d.id !== mpClientId && engineRef.current?.handleRemotePing(d.x, d.y, d.z, d.color, d.callsign),
      onRelicCollected: (d) => engineRef.current?.handleRemoteRelic(d.relicId, d.by),
      onSandboxSpawned: (d) =>
        engineRef.current?.handleRemoteSandboxSpawn(d.propType, d.x, d.y, d.z, d.vx, d.vy, d.vz),
      onSandboxPulsed: (d) => engineRef.current?.handleRemotePulse(d.x, d.y, d.z),
    });
    return () => {
      mpClient.setGameHandlers({});
    };
  }, [activeRoom, mpClientId]);

  const togglePause = () => {
    soundEngine.playUiClick();
    const next = !paused;
    setPaused(next);
    engineRef.current?.setPaused(next);
  };

  const handleRestart = () => {
    soundEngine.playUiClick();
    setPaused(false);
    setVictoryInfo(null);
    engineRef.current?.restartLevel();
  };

  // Touch joystick pointer handlers
  const handleJoyStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    joyPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateJoyFromPointer(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoyFromPointer(e.clientX, e.clientY);
  };

  const handleJoyEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    joyPointerId.current = null;
    setJoyKnob({ x: 0, y: 0 });
    engineRef.current?.setVirtualMove(0, 0);
  };

  const updateJoyFromPointer = (clientX: number, clientY: number) => {
    const el = joyBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setJoyKnob({ x: dx, y: dy });
    engineRef.current?.setVirtualMove(dx / maxR, dy / maxR);
  };

  const showTouch =
    settings.touchControls === 'always' || (settings.touchControls === 'auto' && isTouchDevice);

  return (
    <div className="fixed inset-0 w-screen h-screen overflow-hidden bg-[#0B0F14] touch-game-surface">
      {/* Isolated WebGL canvas container — zero React HUD inside */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Top HUD bar (solid translucent rgba, NO backdrop-blur over WebGL) */}
      <div className="pointer-events-none fixed top-0 left-0 right-0 z-20 p-3 sm:p-5 flex items-start justify-between gap-3">
        {/* World & Objective */}
        <div className="pointer-events-auto bg-[#0B0F14]/82 border border-white/12 rounded-xl px-4 py-2.5 max-w-[68vw]">
          <div className="flex items-center gap-2 text-[11px] font-medium text-[#F59E0B]">
            <span>{world.name}</span>
            <span aria-hidden="true">·</span>
            <span>{hud?.levelTitle ?? world.levels[0].title}</span>
            {hud?.multiplayerCount && hud.multiplayerCount > 1 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#38BDF8] tabular-nums">{hud.multiplayerCount} online</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-3 mt-1">
            <p className="text-sm font-medium text-[#F4F6F9] truncate">
              {hud?.objectiveText ?? 'Explore the world'}
            </p>
            <span className="font-mono-nums text-sm font-semibold text-[#F59E0B] whitespace-nowrap">
              {hud?.progressCurrent ?? 0}/{hud?.progressTarget ?? 0}
            </span>
          </div>
          {hud?.nearestTargetDist != null && (
            <div className="flex items-center gap-2 text-[11px] text-slate-300 mt-1 tabular-nums">
              <Compass
                className="w-3.5 h-3.5 text-[#F59E0B] transition-transform"
                style={{ transform: `rotate(${hud.nearestTargetDirDeg ?? 0}deg)` }}
              />
              <span>Next objective {hud.nearestTargetDist} m</span>
              {hud.puzzleMoves !== undefined && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{hud.puzzleMoves} rotations</span>
                </>
              )}
            </div>
          )}
        </div>

        {/* Right HUD: Timer, Score, FPS, Quick Controls */}
        <div className="pointer-events-auto flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-4 bg-[#0B0F14]/82 border border-white/12 rounded-xl px-4 py-2.5 text-xs tabular-nums">
            <div>
              <span className="text-slate-400 mr-1.5">Time</span>
              <span className="font-mono-nums text-white font-medium">
                {formatTime(hud?.elapsedSec ?? 0)}
              </span>
            </div>
            <div>
              <span className="text-slate-400 mr-1.5">Score</span>
              <span className="font-mono-nums text-[#F59E0B] font-semibold">
                {hud?.score ?? 0}
              </span>
            </div>
            {settings.showFps && (
              <div>
                <span className="text-slate-400 mr-1">FPS</span>
                <span className="font-mono-nums text-slate-200">{hud?.fps ?? 60}</span>
              </div>
            )}
          </div>

          <button
            type="button"
            aria-label={settings.muted ? 'Unmute audio' : 'Mute audio'}
            onClick={() => onUpdateSettings({ ...settings, muted: !settings.muted })}
            className="w-10 h-10 rounded-xl bg-[#0B0F14]/82 border border-white/12 text-slate-200 hover:text-white flex items-center justify-center cursor-pointer"
          >
            {settings.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            aria-label="Switch camera view"
            onClick={() => engineRef.current?.toggleCameraPreset()}
            className="w-10 h-10 rounded-xl bg-[#0B0F14]/82 border border-white/12 text-slate-200 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <Camera className="w-4 h-4" />
          </button>

          <button
            type="button"
            aria-label="Pause game"
            onClick={togglePause}
            className="w-10 h-10 rounded-xl bg-[#0B0F14]/82 border border-white/12 text-white hover:bg-[#18202C] flex items-center justify-center cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Transient center event notification or interact prompt */}
      <div className="pointer-events-none fixed left-1/2 -translate-x-1/2 bottom-28 sm:bottom-24 z-20 flex flex-col items-center gap-2">
        {hud?.lastEventText && (
          <div className="px-4 py-1.5 rounded-lg bg-[#0B0F14]/88 border border-[#F59E0B]/40 text-xs font-medium text-[#FDE68A]">
            {hud.lastEventText}
          </div>
        )}
        {hud?.interactPrompt && !paused && !victoryInfo && (
          <button
            type="button"
            onClick={() => engineRef.current?.triggerInteract()}
            className="pointer-events-auto px-4 py-2 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0F14] text-xs font-semibold cursor-pointer"
          >
            {hud.interactPrompt}
          </button>
        )}
      </div>

      {/* Stamina bar + subtle desktop key legend (Bottom Left) */}
      {!showTouch && !paused && !victoryInfo && (
        <div className="pointer-events-none fixed bottom-5 left-5 z-20 flex flex-col gap-2">
          <div className="bg-[#0B0F14]/80 border border-white/12 rounded-lg px-3 py-2 w-44">
            <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
              <span>Boost Energy</span>
              <span className="font-mono-nums">{hud?.stamina ?? 100}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[#F59E0B] transition-all duration-75"
                style={{ width: `${hud?.stamina ?? 100}%` }}
              />
            </div>
          </div>
          <p className="text-[11px] text-slate-200/85 bg-[#0B0F14]/70 border border-white/10 rounded-lg px-3 py-1.5">
            WASD Move · Shift Boost · Space Jump · E Action · F {worldId === 'kinetic' ? 'Impulse' : 'Ping'} · Drag Orbit
          </p>
        </div>
      )}

      {/* Collapsible Bottom Control Dock (Kinetic Sandbox / Tools) */}
      {worldId === 'kinetic' && !paused && !victoryInfo && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[94vw]">
          <button
            type="button"
            onClick={() => setDockOpen((o) => !o)}
            className="mb-1 px-3 py-1 text-[11px] font-medium text-slate-200 bg-[#0B0F14]/88 border border-white/12 rounded-t-lg inline-flex items-center gap-1 cursor-pointer"
          >
            {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            <span>{dockOpen ? 'Hide Sandbox' : 'Sandbox Tools'}</span>
          </button>

          {dockOpen && (
            <div className="bg-[#0B0F14]/90 border border-white/14 rounded-xl px-4 py-3 flex flex-wrap items-center justify-center gap-4">
              {/* Prop picker */}
              <div className="flex items-center gap-1 p-1 bg-[#121821] rounded-lg">
                {(['sphere', 'crate', 'monolith', 'barrel'] as SandboxPropType[]).map((prop) => {
                  const active = (hud?.sandbox?.selectedProp ?? 'sphere') === prop;
                  return (
                    <button
                      key={prop}
                      type="button"
                      onClick={() => engineRef.current?.setSelectedProp(prop)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer ${
                        active ? 'bg-[#F59E0B] text-[#0B0F14] font-semibold' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {prop}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => engineRef.current?.spawnProp()}
                  className="px-3.5 py-1.5 text-xs font-semibold text-[#0B0F14] bg-[#F59E0B] hover:bg-[#FBBF24] rounded-lg cursor-pointer"
                >
                  Launch
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.triggerPulse()}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-[#18202C] hover:bg-[#222C3C] border border-white/15 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5 text-[#38BDF8]" />
                  <span>Impulse</span>
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.clearSandboxProps()}
                  aria-label="Clear objects"
                  className="p-1.5 text-slate-300 hover:text-white border border-white/12 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="hidden sm:flex items-center gap-4 text-[11px] text-slate-300">
                <label className="flex items-center gap-2">
                  <span>Gravity</span>
                  <input
                    type="range"
                    min={2}
                    max={22}
                    step={0.5}
                    value={hud?.sandbox?.gravity ?? 15.5}
                    onChange={(e) => engineRef.current?.setSandboxGravity(Number(e.target.value))}
                    className="iw-slider w-20"
                  />
                  <span className="font-mono-nums w-7">{(hud?.sandbox?.gravity ?? 15.5).toFixed(1)}</span>
                </label>
                <label className="flex items-center gap-2">
                  <span>Bounce</span>
                  <input
                    type="range"
                    min={0.1}
                    max={0.95}
                    step={0.05}
                    value={hud?.sandbox?.bounciness ?? 0.42}
                    onChange={(e) => engineRef.current?.setSandboxBounciness(Number(e.target.value))}
                    className="iw-slider w-20"
                  />
                  <span className="font-mono-nums w-7">{Math.round((hud?.sandbox?.bounciness ?? 0.42) * 100)}%</span>
                </label>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Touch Controls (Virtual Joystick + Action Pad) */}
      {showTouch && !paused && !victoryInfo && (
        <>
          <div
            ref={joyBaseRef}
            onPointerDown={handleJoyStart}
            onPointerMove={handleJoyMove}
            onPointerUp={handleJoyEnd}
            onPointerCancel={handleJoyEnd}
            className="fixed bottom-6 left-6 z-20 w-28 h-28 rounded-full bg-[#0B0F14]/65 border border-white/20 flex items-center justify-center touch-game-surface"
          >
            <div
              className="w-12 h-12 rounded-full bg-[#F59E0B]/85 border-2 border-white/60 pointer-events-none"
              style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
            />
          </div>

          <div className="fixed bottom-6 right-6 z-20 grid grid-cols-2 gap-3">
            <button
              type="button"
              onPointerDown={() => engineRef.current?.setSprint(true)}
              onPointerUp={() => engineRef.current?.setSprint(false)}
              onPointerLeave={() => engineRef.current?.setSprint(false)}
              className="w-14 h-14 rounded-full bg-[#0B0F14]/75 border border-white/20 text-white text-[11px] font-semibold flex flex-col items-center justify-center"
            >
              <Zap className="w-4 h-4 text-[#F59E0B]" />
              <span>Boost</span>
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.triggerJump()}
              className="w-14 h-14 rounded-full bg-[#0B0F14]/75 border border-white/20 text-white text-[11px] font-semibold flex flex-col items-center justify-center"
            >
              <ArrowUp className="w-4 h-4 text-white" />
              <span>Jump</span>
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.triggerPulse()}
              className="w-14 h-14 rounded-full bg-[#0B0F14]/75 border border-white/20 text-white text-[11px] font-semibold flex flex-col items-center justify-center"
            >
              <Radio className="w-4 h-4 text-[#38BDF8]" />
              <span>{worldId === 'kinetic' ? 'Wave' : 'Ping'}</span>
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.triggerInteract()}
              className="w-14 h-14 rounded-full bg-[#F59E0B] text-[#0B0F14] text-[11px] font-bold flex items-center justify-center"
            >
              Act
            </button>
          </div>
        </>
      )}

      {/* Pause Modal */}
      {paused && !victoryInfo && (
        <div className="fixed inset-0 z-30 bg-[#0B0F14]/75 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#121821] border border-white/12 p-6 iw-enter">
            <p className="text-xs font-medium text-[#F59E0B] mb-1">{world.name}</p>
            <h2 className="font-display text-2xl font-semibold text-[#F4F6F9] mb-6">
              Game Paused
            </h2>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={togglePause}
                className="w-full py-3 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0F14] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Resume</span>
              </button>
              <button
                type="button"
                onClick={handleRestart}
                className="w-full py-2.5 rounded-lg bg-[#18202C] hover:bg-[#222C3C] text-white border border-white/12 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Restart Stage</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ ...settings, muted: !settings.muted })}
                className="w-full py-2.5 rounded-lg bg-[#0E131B] hover:bg-[#18202C] text-slate-200 border border-white/10 text-sm font-medium cursor-pointer"
              >
                Audio: {settings.muted ? 'Muted' : 'On'}
              </button>
              <button
                type="button"
                onClick={onExit}
                className="w-full py-2.5 rounded-lg text-slate-300 hover:text-white text-sm font-medium cursor-pointer"
              >
                Exit to Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory Summary Modal */}
      {victoryInfo && (
        <div className="fixed inset-0 z-30 bg-[#0B0F14]/80 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#121821] border border-[#F59E0B]/40 p-7 text-center iw-enter">
            <p className="text-xs font-medium text-[#F59E0B] mb-1">{world.name}</p>
            <h2 className="font-display text-3xl font-semibold text-white mb-4">
              Stage Complete
            </h2>

            <div className="flex items-center justify-center gap-2 mb-6">
              {[1, 2, 3].map((n) => (
                <Star
                  key={n}
                  className={`w-8 h-8 ${
                    n <= victoryInfo.stars
                      ? 'text-[#F59E0B] fill-[#F59E0B]'
                      : 'text-slate-600'
                  }`}
                />
              ))}
            </div>

            <div className="grid grid-cols-2 gap-4 py-4 mb-6 border-y border-white/[0.08]">
              <div>
                <p className="text-xs text-slate-400">Clear Time</p>
                <p className="font-display text-xl font-semibold text-white tabular-nums mt-0.5">
                  {formatTime(victoryInfo.elapsedSec)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Score</p>
                <p className="font-display text-xl font-semibold text-[#F59E0B] tabular-nums mt-0.5">
                  {victoryInfo.score}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              {nextLevel && (
                <button
                  type="button"
                  onClick={() => {
                    setVictoryInfo(null);
                    onSwitchLevel(worldId, nextLevel.id);
                  }}
                  className="w-full py-3 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0F14] text-sm font-semibold cursor-pointer"
                >
                  Next Stage: {nextLevel.title}
                </button>
              )}
              <button
                type="button"
                onClick={handleRestart}
                className="w-full py-2.5 rounded-lg bg-[#18202C] hover:bg-[#222C3C] text-white border border-white/12 text-sm font-medium cursor-pointer"
              >
                Replay Stage
              </button>
              <button
                type="button"
                onClick={onExit}
                className="w-full py-2 text-slate-300 hover:text-white text-sm font-medium cursor-pointer"
              >
                Return to Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
