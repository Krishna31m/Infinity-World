import { useState } from 'react';
import type { GameSettings, GraphicsQuality, TouchControlsMode } from '../types';
import { soundEngine } from '../utils/audio';

interface SettingsScreenProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onResetProgress: () => void;
  onReplayOnboarding: () => void;
}

export function SettingsScreen({
  settings,
  onChange,
  onResetProgress,
  onReplayOnboarding,
}: SettingsScreenProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  const patch = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    soundEngine.playUiClick();
    onChange({ ...settings, [key]: value });
  };

  return (
    <main className="max-w-[820px] mx-auto px-4 sm:px-6 pt-8 pb-24 md:pb-16 iw-enter">
      <div className="mb-8">
        <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#F4F6F9]">
          Settings
        </h1>
        <p className="text-sm text-slate-400 mt-1.5">
          Tune 3D graphics, camera response, audio levels, and touch controls. Saved automatically.
        </p>
      </div>

      <div className="space-y-6">
        {/* Graphics */}
        <section className="rounded-xl bg-[#121821] border border-white/[0.08] p-6 space-y-5">
          <h2 className="font-display text-lg font-semibold text-[#F4F6F9]">Graphics & Display</h2>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-[#F4F6F9]">Render Quality</p>
              <p className="text-xs text-slate-400">Adjusts shadows, resolution scale, and antialiasing.</p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#0B0F14] rounded-lg border border-white/[0.08]">
              {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => patch('graphics', q)}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer transition-colors ${
                    settings.graphics === q
                      ? 'bg-[#F59E0B] text-[#0B0F14] font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 pt-3 border-t border-white/[0.06]">
            <div>
              <p className="text-sm font-medium text-[#F4F6F9]">Field of View</p>
              <p className="text-xs text-slate-400">Base camera viewing angle in degrees.</p>
            </div>
            <div className="flex items-center gap-3 w-48">
              <input
                type="range"
                min={55}
                max={85}
                step={1}
                value={settings.fov}
                onChange={(e) => onChange({ ...settings, fov: Number(e.target.value) })}
                className="iw-slider flex-1"
              />
              <span className="text-xs font-mono-nums text-slate-200 w-9 text-right">
                {settings.fov}°
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 pt-3 border-t border-white/[0.06]">
            <div>
              <p className="text-sm font-medium text-[#F4F6F9]">Show FPS Counter</p>
              <p className="text-xs text-slate-400">Displays frame rate during 3D gameplay.</p>
            </div>
            <button
              type="button"
              onClick={() => patch('showFps', !settings.showFps)}
              className={`px-4 py-1.5 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                settings.showFps
                  ? 'bg-[#F59E0B] text-[#0B0F14] border-[#F59E0B] font-semibold'
                  : 'bg-[#0B0F14] text-slate-300 border-white/12'
              }`}
            >
              {settings.showFps ? 'On' : 'Off'}
            </button>
          </div>
        </section>

        {/* Controls */}
        <section className="rounded-xl bg-[#121821] border border-white/[0.08] p-6 space-y-5">
          <h2 className="font-display text-lg font-semibold text-[#F4F6F9]">Controls</h2>

          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-[#F4F6F9]">Camera Sensitivity</p>
              <p className="text-xs text-slate-400">Affects mouse drag and touch orbit speed.</p>
            </div>
            <div className="flex items-center gap-3 w-48">
              <input
                type="range"
                min={0.4}
                max={2.0}
                step={0.1}
                value={settings.sensitivity}
                onChange={(e) => onChange({ ...settings, sensitivity: Number(e.target.value) })}
                className="iw-slider flex-1"
              />
              <span className="text-xs font-mono-nums text-slate-200 w-9 text-right">
                {settings.sensitivity.toFixed(1)}x
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 pt-3 border-t border-white/[0.06]">
            <div>
              <p className="text-sm font-medium text-[#F4F6F9]">Invert Vertical Look</p>
              <p className="text-xs text-slate-400">Reverse vertical camera drag direction.</p>
            </div>
            <button
              type="button"
              onClick={() => patch('invertY', !settings.invertY)}
              className={`px-4 py-1.5 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                settings.invertY
                  ? 'bg-[#F59E0B] text-[#0B0F14] border-[#F59E0B] font-semibold'
                  : 'bg-[#0B0F14] text-slate-300 border-white/12'
              }`}
            >
              {settings.invertY ? 'Inverted' : 'Standard'}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-white/[0.06]">
            <div>
              <p className="text-sm font-medium text-[#F4F6F9]">On-Screen Touch Controls</p>
              <p className="text-xs text-slate-400">Virtual joystick and action buttons for mobile and tablet.</p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#0B0F14] rounded-lg border border-white/[0.08]">
              {(['auto', 'always', 'off'] as TouchControlsMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => patch('touchControls', mode)}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer transition-colors ${
                    settings.touchControls === mode
                      ? 'bg-[#F59E0B] text-[#0B0F14] font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Audio */}
        <section className="rounded-xl bg-[#121821] border border-white/[0.08] p-6 space-y-5">
          <h2 className="font-display text-lg font-semibold text-[#F4F6F9]">Audio</h2>

          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-[#F4F6F9]">Master Volume</p>
              <p className="text-xs text-slate-400">Controls footsteps, chimes, impacts, and UI feedback.</p>
            </div>
            <div className="flex items-center gap-3 w-48">
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.masterVolume}
                onChange={(e) => onChange({ ...settings, masterVolume: Number(e.target.value) })}
                className="iw-slider flex-1"
              />
              <span className="text-xs font-mono-nums text-slate-200 w-9 text-right">
                {Math.round(settings.masterVolume * 100)}%
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 pt-3 border-t border-white/[0.06]">
            <div>
              <p className="text-sm font-medium text-[#F4F6F9]">Mute Audio</p>
              <p className="text-xs text-slate-400">Silence all procedural game audio.</p>
            </div>
            <button
              type="button"
              onClick={() => patch('muted', !settings.muted)}
              className={`px-4 py-1.5 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                settings.muted
                  ? 'bg-red-500/20 text-red-200 border-red-400/40'
                  : 'bg-[#0B0F14] text-slate-300 border-white/12'
              }`}
            >
              {settings.muted ? 'Muted' : 'Active'}
            </button>
          </div>
        </section>

        {/* Data & Onboarding */}
        <section className="rounded-xl bg-[#121821] border border-white/[0.08] p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#F4F6F9]">Account Data</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Replay the intro tour or clear saved progress on this device.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onReplayOnboarding}
              className="px-4 py-2 text-xs font-medium text-slate-200 hover:text-white border border-white/12 rounded-lg cursor-pointer"
            >
              Replay Intro
            </button>
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="px-4 py-2 text-xs font-medium text-red-300 hover:text-red-200 border border-red-400/25 rounded-lg cursor-pointer"
              >
                Reset Progress
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetProgress();
                    setConfirmReset(false);
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-500 rounded-lg cursor-pointer"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-2 text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
