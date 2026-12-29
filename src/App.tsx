/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { HudOverlay } from './components/HudOverlay';
import { MobileControls } from './components/MobileControls';
import { PauseModal } from './components/PauseModal';
import { TitleOverlay } from './components/TitleOverlay';
import { KiteBattleEngine } from './game/engine';
import { DEFAULT_HUD_SNAPSHOT, HudSnapshot } from './game/types';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<KiteBattleEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(DEFAULT_HUD_SNAPSHOT);
  const [ready, setReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new KiteBattleEngine(canvas, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    let cancelled = false;
    engine
      .init()
      .then(() => {
        if (!cancelled) setReady(true);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const message = err instanceof Error ? err.message : 'Unable to initialize 3D engine.';
          setInitError(message);
        }
      });

    return () => {
      cancelled = true;
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#c5d7e8]">
      {/* Isolated Babylon.js 3D viewport */}
      <canvas
        ref={canvasRef}
        className="block h-full w-full touch-none outline-none"
        aria-label="KITE BATTLE 3D viewport"
      />

      {/* Graceful loading state before first frame */}
      {!ready && !initError && (
        <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#b7d1ea] text-slate-900">
          <div
            className="font-display text-5xl font-bold tracking-tight"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            KITE BATTLE
          </div>
          <p className="mt-2 text-xs font-medium text-slate-800/80">
            Loading Ahmedabad rooftops…
          </p>
        </div>
      )}

      {/* Graceful error fallback if WebGL/WebGPU is unavailable */}
      {initError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950 p-6 text-slate-100">
          <div className="max-w-md rounded-xl border border-white/15 bg-slate-900 p-6 text-center">
            <h1 className="font-display text-3xl font-bold text-white" style={{ fontFamily: 'var(--font-display)' }}>
              3D Graphics Unavailable
            </h1>
            <p className="mt-2 text-sm text-slate-300">{initError}</p>
            <p className="mt-3 text-xs text-slate-400">
              Enable hardware acceleration or open in a modern browser supporting WebGL 2 or WebGPU.
            </p>
          </div>
        </div>
      )}

      {/* Title Screen */}
      {ready && hud.phase === 'title' && (
        <TitleOverlay
          selectedThemeId={hud.selectedKiteThemeId}
          bestScore={hud.bestScore}
          onStart={() => engineRef.current?.startGame()}
          onSelectTheme={(id) => engineRef.current?.setKiteTheme(id)}
        />
      )}

      {/* Active Gameplay HUD */}
      {ready && hud.phase === 'playing' && (
        <>
          <HudOverlay
            hud={hud}
            onTogglePause={() => engineRef.current?.togglePause()}
            onRestart={() => engineRef.current?.restartGame()}
            onCycleCamera={() => engineRef.current?.cycleCameraMode()}
            onToggleMute={() => engineRef.current?.toggleMute()}
          />
          {hud.showTouchControls && (
            <MobileControls
              onJoystick={(x, y) => engineRef.current?.setTouchJoystick(x, y)}
              onReel={(active) => engineRef.current?.setTouchReel(active)}
              onRelease={(active) => engineRef.current?.setTouchRelease(active)}
              onTug={() => engineRef.current?.triggerTug()}
            />
          )}
        </>
      )}

      {/* Pause & Settings / Manjha Snapped Modal */}
      {ready && (hud.phase === 'paused' || hud.phase === 'snapped') && (
        <PauseModal
          hud={hud}
          onResume={() => engineRef.current?.togglePause()}
          onRestart={() => engineRef.current?.restartGame()}
          onMainMenu={() => engineRef.current?.returnToTitle()}
          onQualityChange={(q) => engineRef.current?.setGraphicsQuality(q)}
          onCameraModeChange={(m) => engineRef.current?.setCameraMode(m)}
          onSensitivityChange={(v) => engineRef.current?.setCameraSensitivity(v)}
          onToggleTouchControls={(show) => engineRef.current?.setShowTouchControls(show)}
          onSelectTheme={(id) => engineRef.current?.setKiteTheme(id)}
        />
      )}
    </main>
  );
}
