import { useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { HERO_IMAGE, SUIT_ACCENTS, WORLDS } from '../data/worlds';
import { soundEngine } from '../utils/audio';

interface OnboardingScreenProps {
  initialCallsign: string;
  initialSuitId: string;
  onComplete: (callsign: string, suitId: string) => void;
}

const SLIDES = [
  {
    title: 'Five Real-Time 3D Worlds',
    subtitle: 'Open World · Adventure · Puzzle · Sandbox · Multiplayer',
    body: 'Roam sunlit coastal ruins, leap across volcanic basalt bridges, align optical light-beam prisms, test physics contraptions, and gather live with friends.',
    image: HERO_IMAGE,
  },
  {
    title: 'Built for Touch and Desktop',
    subtitle: 'Smooth Controls · Responsive Camera',
    body: 'Use the virtual joystick and action buttons on phones and tablets, or WASD, Space, E, F, and mouse-drag orbit on desktop with full procedural audio.',
    image: WORLDS[2].image,
  },
  {
    title: 'Configure Your Explorer',
    subtitle: 'Profile Saved Locally',
    body: 'Pick your callsign and suit accent. Both carry across solo expeditions and live multiplayer rooms hosted from Horizon Plaza.',
    image: WORLDS[4].image,
  },
];

export function OnboardingScreen({
  initialCallsign,
  initialSuitId,
  onComplete,
}: OnboardingScreenProps) {
  const [step, setStep] = useState(0);
  const [callsign, setCallsign] = useState(initialCallsign);
  const [suitId, setSuitId] = useState(initialSuitId);
  const [imgFailed, setImgFailed] = useState<Record<number, boolean>>({});

  const slide = SLIDES[step];
  const isLast = step === SLIDES.length - 1;

  const finish = () => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    onComplete(callsign.trim() || 'Voyager', suitId);
  };

  return (
    <div className="min-h-screen bg-[#0B0F14] flex flex-col lg:flex-row">
      {/* Visual showcase side */}
      <div className="relative lg:w-[58%] min-h-[38vh] lg:min-h-screen overflow-hidden bg-[#121821]">
        {!imgFailed[step] && (
          <img
            src={slide.image}
            alt={slide.title}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed((prev) => ({ ...prev, [step]: true }))}
            className="w-full h-full object-cover object-center transition-opacity duration-300"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F14] via-[#0B0F14]/25 to-transparent lg:bg-gradient-to-r lg:from-transparent lg:via-[#0B0F14]/20 lg:to-[#0B0F14]" />
        <div className="absolute top-6 left-6 right-6 flex items-center justify-between">
          <span className="font-display text-lg font-semibold tracking-tight text-white">
            Infinity World
          </span>
          <button
            type="button"
            onClick={finish}
            className="text-sm font-medium text-slate-200 hover:text-white px-3 py-1.5 cursor-pointer"
          >
            Skip
          </button>
        </div>
      </div>

      {/* Content / setup side */}
      <div className="flex-1 flex flex-col justify-center px-6 py-10 sm:px-12 lg:px-16 max-w-xl mx-auto lg:mx-0">
        <div className="iw-enter" key={step}>
          <p className="text-xs font-medium text-[#F59E0B] mb-3">{slide.subtitle}</p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#F4F6F9] mb-4">
            {slide.title}
          </h1>
          <p className="text-base text-slate-300 leading-relaxed mb-8">{slide.body}</p>

          {isLast && (
            <div className="space-y-6 mb-8">
              <div>
                <label
                  htmlFor="onboard-callsign"
                  className="block text-sm font-medium text-slate-200 mb-2"
                >
                  Explorer Callsign
                </label>
                <input
                  id="onboard-callsign"
                  type="text"
                  maxLength={20}
                  value={callsign}
                  onChange={(e) => setCallsign(e.target.value)}
                  placeholder="Enter your name"
                  className="w-full px-4 py-3 rounded-lg bg-[#121821] border border-white/12 text-[#F4F6F9] placeholder-slate-500 focus:outline-none focus:border-[#F59E0B] transition-colors"
                />
              </div>

              <div>
                <span className="block text-sm font-medium text-slate-200 mb-3">
                  Suit Accent Color
                </span>
                <div className="grid grid-cols-5 gap-3">
                  {SUIT_ACCENTS.map((accent) => {
                    const selected = suitId === accent.id;
                    return (
                      <button
                        key={accent.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setSuitId(accent.id);
                        }}
                        title={accent.label}
                        className={`h-12 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                          selected
                            ? 'border-white bg-[#18202C]'
                            : 'border-white/10 bg-[#121821] hover:border-white/25'
                        }`}
                      >
                        <span
                          className="w-6 h-6 rounded-full flex items-center justify-center"
                          style={{ backgroundColor: accent.hex }}
                        >
                          {selected && <Check className="w-3.5 h-3.5 text-[#0B0F14]" strokeWidth={3} />}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-slate-400 mt-2">
                  Selected: {SUIT_ACCENTS.find((a) => a.id === suitId)?.label}
                </p>
              </div>
            </div>
          )}

          {/* Step progress hairline & controls */}
          <div className="flex items-center gap-6 pt-2">
            <div className="flex items-center gap-2">
              {SLIDES.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`Step ${idx + 1}`}
                  onClick={() => setStep(idx)}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === step ? 'w-8 bg-[#F59E0B]' : 'w-2 bg-white/20 hover:bg-white/40'
                  }`}
                />
              ))}
            </div>

            <div className="flex-1 flex justify-end gap-3">
              {step > 0 && (
                <button
                  type="button"
                  onClick={() => setStep((s) => s - 1)}
                  className="px-4 py-2.5 text-sm font-medium text-slate-300 hover:text-white border border-white/12 rounded-lg transition-colors cursor-pointer"
                >
                  Back
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  if (isLast) finish();
                  else setStep((s) => s + 1);
                }}
                className="px-6 py-2.5 text-sm font-semibold text-[#0B0F14] bg-[#F59E0B] hover:bg-[#FBBF24] rounded-lg inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <span>{isLast ? 'Enter World' : 'Continue'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
