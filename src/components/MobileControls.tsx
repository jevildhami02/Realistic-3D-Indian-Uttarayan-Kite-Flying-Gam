import React, { useRef, useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, Zap } from 'lucide-react';

interface MobileControlsProps {
  onJoystick: (x: number, y: number) => void;
  onReel: (active: boolean) => void;
  onRelease: (active: boolean) => void;
  onTug: () => void;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  onJoystick,
  onReel,
  onRelease,
  onTug,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const activePointerRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const updateStick = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = rect.width * 0.36;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    // Invert Y so dragging upward climbs (+1)
    onJoystick(dx / maxR, -dy / maxR);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    activePointerRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateStick(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerRef.current !== e.pointerId) return;
    activePointerRef.current = null;
    setKnob({ x: 0, y: 0 });
    onJoystick(0, 0);
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-16 z-10 flex items-end justify-between px-4 sm:bottom-6 sm:px-8">
      {/* Left: Virtual Joystick */}
      <div
        ref={padRef}
        role="application"
        aria-label="Kite steering joystick"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="pointer-events-auto relative flex h-28 w-28 touch-none items-center justify-center rounded-full border border-white/25 bg-slate-950/55 shadow-xl sm:h-32 sm:w-32"
      >
        <div className="pointer-events-none h-20 w-20 rounded-full border border-dashed border-white/20" />
        <div
          className="pointer-events-none absolute h-12 w-12 rounded-full border-2 border-white/80 bg-amber-500/90 shadow-md"
          style={{
            transform: `translate(${knob.x}px, ${knob.y}px)`,
          }}
        />
      </div>

      {/* Right: Reel In, Release, and Khech Tug */}
      <div className="pointer-events-auto flex flex-col items-end gap-2.5">
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onTug();
          }}
          aria-label="Tug string (Khech)"
          className="flex h-12 min-w-[108px] touch-none items-center justify-center gap-1.5 rounded-lg border border-amber-300/60 bg-amber-500/90 px-4 text-xs font-bold tracking-wide text-slate-950 shadow-lg active:scale-95"
        >
          <Zap className="h-4 w-4 fill-slate-950" />
          Tug
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onRelease(true);
            }}
            onPointerUp={() => onRelease(false)}
            onPointerLeave={() => onRelease(false)}
            onPointerCancel={() => onRelease(false)}
            aria-label="Release string (Dheel)"
            className="flex h-12 min-w-[78px] touch-none flex-col items-center justify-center rounded-lg border border-white/20 bg-slate-950/72 px-3 text-[11px] font-semibold text-slate-100 shadow-lg active:bg-slate-800"
          >
            <ArrowUpFromLine className="mb-0.5 h-3.5 w-3.5 text-sky-300" />
            Release
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onReel(true);
            }}
            onPointerUp={() => onReel(false)}
            onPointerLeave={() => onReel(false)}
            onPointerCancel={() => onReel(false)}
            aria-label="Reel in string"
            className="flex h-12 min-w-[78px] touch-none flex-col items-center justify-center rounded-lg border border-white/20 bg-slate-950/72 px-3 text-[11px] font-semibold text-slate-100 shadow-lg active:bg-slate-800"
          >
            <ArrowDownToLine className="mb-0.5 h-3.5 w-3.5 text-emerald-300" />
            Reel
          </button>
        </div>
      </div>
    </div>
  );
};
