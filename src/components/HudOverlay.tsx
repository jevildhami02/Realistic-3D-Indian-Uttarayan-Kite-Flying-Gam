import React, { useEffect, useState } from 'react';
import { Camera, Pause, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface HudOverlayProps {
  hud: HudSnapshot;
  onTogglePause: () => void;
  onRestart: () => void;
  onCycleCamera: () => void;
  onToggleMute: () => void;
}

function getCardinal(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  onTogglePause,
  onRestart,
  onCycleCamera,
  onToggleMute,
}) => {
  const [eventBanner, setEventBanner] = useState<string | null>(null);

  useEffect(() => {
    if (!hud.lastEventText || hud.lastEventSeq === 0) return;
    setEventBanner(hud.lastEventText);
    const id = window.setTimeout(() => setEventBanner(null), 1900);
    return () => window.clearTimeout(id);
  }, [hud.lastEventSeq, hud.lastEventText]);

  const tensionLevel =
    hud.tensionPct >= 86
      ? { label: 'Critical', bar: 'bg-red-500', text: 'text-red-300' }
      : hud.tensionPct >= 66
      ? { label: 'High', bar: 'bg-amber-400', text: 'text-amber-200' }
      : hud.tensionPct >= 28
      ? { label: 'Balanced', bar: 'bg-emerald-400', text: 'text-emerald-200' }
      : { label: 'Slack', bar: 'bg-sky-300', text: 'text-sky-200' };

  const cameraLabel =
    hud.cameraMode === 'terrace' ? 'Terrace' : hud.cameraMode === 'chase' ? 'Chase' : 'Sky';

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-5">
      {/* Top Perimeter Row */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left: Wind Compass + Kite Flight Telemetry */}
        <div className="flex items-center gap-3 rounded-lg border border-white/15 bg-slate-950/68 px-3.5 py-2.5 text-slate-50 shadow-lg">
          {/* Wind Compass Arrow */}
          <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/25 bg-slate-900/80">
            <span className="absolute top-0.5 text-[8px] font-semibold text-slate-400">N</span>
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              aria-hidden="true"
              style={{
                transform: `rotate(${hud.windDirectionDeg}deg)`,
                transition: 'transform 180ms cubic-bezier(0.16,1,0.3,1)',
              }}
            >
              <path d="M12 2L17 18L12 14.5L7 18L12 2Z" fill="#fbbf24" />
            </svg>
          </div>

          <div className="flex flex-col leading-tight">
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono text-lg font-semibold tabular-nums text-white">
                {hud.windSpeedKmh}
              </span>
              <span className="text-[11px] font-medium text-slate-300">
                km/h · {getCardinal(hud.windDirectionDeg)} · {hud.windGustLabel}
              </span>
            </div>
            <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-300">
              <span className="font-medium text-amber-300">{hud.kiteStatus}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">Alt {hud.altitudeM}m</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">Line {hud.stringLengthM}m</span>
            </div>
          </div>
        </div>

        {/* Top-Right: Score & Controls */}
        <div className="pointer-events-auto flex items-center gap-2">
          <div className="rounded-lg border border-white/15 bg-slate-950/68 px-3.5 py-2 text-right text-slate-50 shadow-lg">
            <div className="font-mono text-xl font-semibold leading-none tabular-nums text-white">
              {hud.score.toLocaleString()}
            </div>
            <div className="mt-1 text-[11px] font-medium text-slate-300 tabular-nums">
              Cuts {hud.cuts} · Rings {hud.ringsPassed}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onCycleCamera}
              title={`Switch camera (${cameraLabel})`}
              aria-label={`Camera mode ${cameraLabel}. Click to cycle.`}
              className="flex h-10 items-center gap-1.5 rounded-lg border border-white/15 bg-slate-950/72 px-2.5 text-xs font-medium text-slate-100 transition-colors hover:bg-slate-800/90 focus-visible:outline-2 focus-visible:outline-amber-400 whitespace-nowrap"
            >
              <Camera className="h-4 w-4 text-amber-400" />
              <span className="hidden sm:inline">{cameraLabel}</span>
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              title={hud.muted ? 'Unmute audio' : 'Mute audio'}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-slate-950/72 text-slate-100 transition-colors hover:bg-slate-800/90 focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              {hud.muted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onRestart}
              title="Restart flight"
              aria-label="Restart flight"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-slate-950/72 text-slate-100 transition-colors hover:bg-slate-800/90 focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <RotateCcw className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onTogglePause}
              title="Pause & settings (Esc)"
              aria-label="Pause and open settings"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-slate-950/72 text-slate-100 transition-colors hover:bg-slate-800/90 focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Transient Event Callout (Kai Po Che! / Thermal Boost) */}
      {eventBanner && (
        <div className="mx-auto mt-4 self-start rounded-md border border-amber-300/40 bg-slate-950/78 px-4 py-1.5 text-center shadow-lg transition-opacity duration-150">
          <span
            className="font-display text-2xl font-bold tracking-wide text-amber-300"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {eventBanner}
          </span>
        </div>
      )}

      {/* Bottom Perimeter Row: Compact String Tension Meter */}
      <div className="mt-auto flex flex-col items-center gap-1.5">
        <div className="w-full max-w-[300px] rounded-lg border border-white/15 bg-slate-950/68 px-3.5 py-2 shadow-lg">
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <span className="font-medium text-slate-200">String Tension</span>
            <span className={`font-mono font-semibold tabular-nums ${tensionLevel.text}`}>
              {hud.tensionPct}% · {tensionLevel.label}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className={`h-full rounded-full ${tensionLevel.bar}`}
              style={{
                width: `${Math.min(100, Math.max(0, hud.tensionPct))}%`,
                transition: 'width 90ms linear',
              }}
            />
          </div>
        </div>

        {/* Subtle desktop key hint when touch controls are hidden */}
        {!hud.showTouchControls && (
          <span className="hidden text-[11px] font-medium text-slate-900/75 drop-shadow-[0_1px_6px_rgba(255,255,255,0.75)] sm:inline">
            WASD Steer · E Reel · Q Release · Space Tug · Drag Look · C Camera
          </span>
        )}
      </div>
    </div>
  );
};
