import React from 'react';
import { Home, Play, RotateCcw } from 'lucide-react';
import { CameraMode, GraphicsQualitySetting, HudSnapshot, KITE_THEMES } from '../game/types';

interface PauseModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
  onQualityChange: (q: GraphicsQualitySetting) => void;
  onCameraModeChange: (m: CameraMode) => void;
  onSensitivityChange: (v: number) => void;
  onToggleTouchControls: (show: boolean) => void;
  onSelectTheme: (themeId: string) => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  hud,
  onResume,
  onRestart,
  onMainMenu,
  onQualityChange,
  onCameraModeChange,
  onSensitivityChange,
  onToggleTouchControls,
  onSelectTheme,
}) => {
  const isSnapped = hud.phase === 'snapped';

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/55 p-4">
      <div className="w-full max-w-md rounded-xl border border-white/15 bg-slate-950/92 p-6 text-slate-100 shadow-2xl">
        <div className="flex items-baseline justify-between border-b border-white/10 pb-3.5">
          <div>
            <h2
              className="font-display text-3xl font-bold tracking-tight text-white"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {isSnapped ? 'Manjha Snapped' : 'Paused'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {isSnapped
                ? hud.snapReason || 'Your kite broke free in the wind.'
                : `${hud.rendererLabel} · Quality ${hud.resolvedQuality}`}
            </p>
          </div>
          <div className="text-right font-mono tabular-nums">
            <div className="text-xl font-semibold text-amber-300">{hud.score.toLocaleString()}</div>
            <div className="text-[11px] text-slate-400">Best {hud.bestScore.toLocaleString()}</div>
          </div>
        </div>

        {/* Summary stats row */}
        <div className="mt-4 grid grid-cols-3 gap-2 border-b border-white/10 pb-4 text-center">
          <div>
            <div className="font-mono text-lg font-semibold tabular-nums text-white">{hud.cuts}</div>
            <div className="text-[11px] text-slate-400">Kites Cut</div>
          </div>
          <div>
            <div className="font-mono text-lg font-semibold tabular-nums text-white">{hud.ringsPassed}</div>
            <div className="text-[11px] text-slate-400">Thermal Rings</div>
          </div>
          <div>
            <div className="font-mono text-lg font-semibold tabular-nums text-white">{hud.altitudeM}m</div>
            <div className="text-[11px] text-slate-400">Altitude</div>
          </div>
        </div>

        {/* Settings */}
        <div className="mt-4 space-y-4">
          {/* Graphics Quality */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-200">Graphics Quality</span>
              <span className="text-slate-400 capitalize">{hud.resolvedQuality} active</span>
            </div>
            <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-900 p-1">
              {(['auto', 'low', 'medium', 'high'] as GraphicsQualitySetting[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onQualityChange(q)}
                  className={`rounded-md py-1.5 text-xs font-medium capitalize transition-colors ${
                    hud.graphicsSetting === q
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {/* Camera Mode */}
          <div>
            <div className="mb-1.5 text-xs font-medium text-slate-200">Camera View</div>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-900 p-1">
              {(
                [
                  { id: 'terrace', label: 'Terrace' },
                  { id: 'chase', label: 'Chase' },
                  { id: 'sky', label: 'Wide Sky' },
                ] as Array<{ id: CameraMode; label: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onCameraModeChange(m.id)}
                  className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
                    hud.cameraMode === m.id
                      ? 'bg-white text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Camera Sensitivity Slider */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <label htmlFor="kb-sens" className="font-medium text-slate-200">
                Camera Sensitivity
              </label>
              <span className="font-mono tabular-nums text-slate-300">
                {hud.cameraSensitivity.toFixed(1)}×
              </span>
            </div>
            <input
              id="kb-sens"
              type="range"
              min={0.4}
              max={2.0}
              step={0.1}
              value={hud.cameraSensitivity}
              onChange={(e) => onSensitivityChange(parseFloat(e.target.value))}
              className="kb-slider w-full"
            />
          </div>

          {/* Patang Design + Touch Toggle */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-1.5">
              {KITE_THEMES.map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => onSelectTheme(theme.id)}
                  title={theme.name}
                  aria-label={`Select ${theme.name} kite`}
                  className={`h-6 w-6 rounded-full border-2 transition-transform ${
                    hud.selectedKiteThemeId === theme.id
                      ? 'scale-110 border-white'
                      : 'border-white/30 hover:scale-105'
                  }`}
                  style={{
                    background: `linear-gradient(135deg, ${theme.primary} 50%, ${theme.secondary} 50%)`,
                  }}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={() => onToggleTouchControls(!hud.showTouchControls)}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                hud.showTouchControls
                  ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                  : 'border-white/15 bg-slate-900 text-slate-300 hover:text-white'
              }`}
            >
              Touch Pad: {hud.showTouchControls ? 'On' : 'Off'}
            </button>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-6 flex items-center gap-2">
          {!isSnapped ? (
            <button
              type="button"
              onClick={onResume}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400"
            >
              <Play className="h-4 w-4 fill-slate-950" />
              Resume
            </button>
          ) : (
            <button
              type="button"
              onClick={onRestart}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400"
            >
              <RotateCcw className="h-4 w-4" />
              Launch Again
            </button>
          )}

          {!isSnapped && (
            <button
              type="button"
              onClick={onRestart}
              title="Restart flight"
              aria-label="Restart flight"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-slate-900 px-3.5 py-2.5 text-sm font-medium text-slate-100 transition-colors hover:bg-slate-800"
            >
              <RotateCcw className="h-4 w-4" />
              Restart
            </button>
          )}

          <button
            type="button"
            onClick={onMainMenu}
            title="Return to Title"
            aria-label="Return to Title"
            className="inline-flex items-center justify-center rounded-lg border border-white/15 bg-slate-900 px-3 py-2.5 text-slate-200 transition-colors hover:bg-slate-800"
          >
            <Home className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
