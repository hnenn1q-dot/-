import React, { useRef, useState } from 'react';

interface TouchJoystickProps {
  onChange: (x: number, y: number) => void;
}

export const TouchJoystick: React.FC<TouchJoystickProps> = ({ onChange }) => {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const maxRadius = 46;

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnob({ x: dx, y: dy });
    onChange(dx / maxRadius, dy / maxRadius);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== null) return;
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    updateFromClient(e.clientX, e.clientY);
  };

  const release = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0 });
    onChange(0, 0);
  };

  return (
    <div
      ref={baseRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={release}
      onPointerCancel={release}
      aria-label="عصا التحكم بالحركة"
      className="touch-joystick-zone relative flex h-36 w-36 items-center justify-center rounded-full border-4 border-[#d9b68c] bg-[#fff8ed]/90 shadow-[0_8px_24px_rgba(61,35,20,0.22)]"
    >
      {/* Subtle directional arrows */}
      <span className="pointer-events-none absolute top-2.5 text-sm font-bold text-[#9c6f46]">
        ▲
      </span>
      <span className="pointer-events-none absolute bottom-2.5 text-sm font-bold text-[#9c6f46]">
        ▼
      </span>
      <span className="pointer-events-none absolute left-3 text-sm font-bold text-[#9c6f46]">
        ◀
      </span>
      <span className="pointer-events-none absolute right-3 text-sm font-bold text-[#9c6f46]">
        ▶
      </span>

      <div
        style={{
          transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
        }}
        className="pointer-events-none h-16 w-16 rounded-full border-4 border-[#fff4e2] bg-gradient-to-b from-[#f7be55] to-[#de9122] shadow-[0_5px_12px_rgba(122,74,18,0.4)] transition-transform duration-75 ease-out"
      />
    </div>
  );
};
