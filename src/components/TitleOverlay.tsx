import React from 'react';
import { Play } from 'lucide-react';
import { KITE_THEMES } from '../game/types';

interface TitleOverlayProps {
  selectedThemeId: string;
  bestScore: number;
  onStart: () => void;
  onSelectTheme: (themeId: string) => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  selectedThemeId,
  bestScore,
  onStart,
  onSelectTheme,
}) => {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10">
      {/* Top quiet brand metadata (single-line unboxed) */}
      <div className="flex items-center justify-between text-xs font-medium tracking-wide text-slate-900/80">
        <span>Ahmedabad · Uttarayan</span>
        {bestScore > 0 && (
          <span className="font-mono tabular-nums">Best {bestScore.toLocaleString()}</span>
        )}
      </div>

      {/* Center-upper bespoke SVG title lockup over calm blue sky negative space */}
      <div className="pointer-events-auto mx-auto flex max-w-xl flex-col items-center text-center">
        <svg
          width="72"
          height="72"
          viewBox="0 0 72 72"
          fill="none"
          aria-hidden="true"
          className="mb-3 drop-shadow-[0_6px_16px_rgba(15,23,42,0.35)]"
        >
          <path d="M36 4L66 34L36 62L6 34L36 4Z" fill="#f97316" stroke="#fff7ed" strokeWidth="2.5" />
          <path d="M36 4L66 34L36 34L6 34L36 4Z" fill="#fbbf24" fillOpacity="0.35" />
          <path d="M36 4V62" stroke="#7c2d12" strokeWidth="2.2" />
          <path d="M7 34Q36 14 65 34" stroke="#7c2d12" strokeWidth="2.2" fill="none" />
          <path d="M36 62L43 70H29L36 62Z" fill="#be123c" stroke="#fff7ed" strokeWidth="1.5" />
          <circle cx="36" cy="27" r="6" fill="#fff7ed" />
          <circle cx="36" cy="27" r="3" fill="#be123c" />
        </svg>

        <h1
          className="font-display text-6xl font-bold tracking-tight text-slate-950 drop-shadow-[0_2px_18px_rgba(255,255,255,0.55)] sm:text-7xl md:text-8xl"
          style={{ fontFamily: 'var(--font-display)', lineHeight: 0.94, textWrap: 'balance' }}
        >
          KITE BATTLE
        </h1>

        <p className="mt-3 max-w-md text-sm font-medium text-slate-900/85 drop-shadow-[0_1px_10px_rgba(255,255,255,0.65)] sm:text-base">
          Ride the winter gusts above Ahmedabad rooftops, manage your manjha tension, and cut rival patangs across the sky.
        </p>

        {/* Live 3D Patang colorway selector */}
        <div className="mt-5 flex flex-col items-center gap-2">
          <div className="flex items-center gap-2">
            {KITE_THEMES.map((theme) => {
              const active = theme.id === selectedThemeId;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => onSelectTheme(theme.id)}
                  title={theme.name}
                  aria-label={`Select ${theme.name} kite`}
                  className={`relative h-8 w-8 rounded-full border-2 transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                    active ? 'scale-110 border-slate-950 shadow-md' : 'border-white/80 hover:scale-105'
                  }`}
                  style={{
                    background: `linear-gradient(135deg, ${theme.primary} 50%, ${theme.secondary} 50%)`,
                  }}
                />
              );
            })}
          </div>
          <span className="text-xs font-semibold text-slate-900/75">
            {KITE_THEMES.find((t) => t.id === selectedThemeId)?.name}
          </span>
        </div>

        {/* Primary CTA */}
        <button
          type="button"
          onClick={onStart}
          className="mt-6 inline-flex items-center gap-2.5 rounded-lg bg-[#0f172a] px-8 py-3.5 text-sm font-semibold tracking-wide text-white shadow-[0_10px_28px_rgba(15,23,42,0.38)] transition-transform duration-150 hover:bg-[#1e293b] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 whitespace-nowrap"
        >
          <Play className="h-4 w-4 fill-amber-400 text-amber-400" />
          Start Game
        </button>
      </div>

      {/* Single flat control hint line */}
      <div className="flex items-center justify-center">
        <div className="rounded-md bg-slate-950/72 px-4 py-2 text-xs font-medium tracking-wide text-slate-100 border border-white/15">
          WASD / Arrows Steer · E Reel · Q Release · Space Tug · Drag Look · Esc Pause
        </div>
      </div>
    </div>
  );
};
