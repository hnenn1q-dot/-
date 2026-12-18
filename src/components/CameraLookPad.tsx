import React, { useRef, useState } from 'react';
import { Move } from 'lucide-react';

interface CameraLookPadProps {
  onOrbit: (deltaYaw: number, deltaPitch: number) => void;
}

/**
 * Dedicated multi-touch camera look zone occupying the RIGHT side of the iPad screen.
 * Tracks its own pointerId independently from the left joystick so children can
 * walk and look around simultaneously without accidental character movement.
 */
export const CameraLookPad: React.FC<CameraLookPadProps> = ({ onOrbit }) => {
  const pointerIdRef = useRef<number | null>(null);
  const lastPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== null) return;
    pointerIdRef.current = e.pointerId;
    lastPosRef.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    const dx = e.clientX - lastPosRef.current.x;
    const dy = e.clientY - lastPosRef.current.y;
    lastPosRef.current = { x: e.clientX, y: e.clientY };

    // Smooth responsive iPad touch sensitivity
    const yawSens = 0.0068;
    const pitchSens = 0.0052;
    onOrbit(dx * yawSens, dy * pitchSens);
  };

  const handleRelease = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = null;
    setDragging(false);
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handleRelease}
      onPointerCancel={handleRelease}
      aria-label="منطقة لمس لتحريك زاوية الكاميرا"
      className="touch-joystick-zone pointer-events-auto fixed top-16 right-0 bottom-0 z-10 w-[52%]"
    >
      <div
        className={`pointer-events-none absolute top-4 right-4 flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-opacity ${
          dragging
            ? 'bg-[#6b3f24]/85 text-[#fffaf2] opacity-100'
            : 'bg-[#fffaf2]/80 text-[#6e4629] opacity-85'
        }`}
      >
        <Move className="h-3.5 w-3.5" />
        <span>اسحب هنا لتحريك الكاميرا</span>
      </div>
    </div>
  );
};
