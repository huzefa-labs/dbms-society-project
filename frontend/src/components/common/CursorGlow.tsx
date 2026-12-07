import React, { useEffect, useRef, useState } from 'react';

// A small ring tight on the cursor plus a larger soft glow a half-second behind
// it — both driven by the same mousemove sample, the lag comes purely from
// giving them different CSS transition durations, so there's no animation
// loop involved at all. Skipped on touch devices and under reduced motion.
export const CursorGlow: React.FC = () => {
  const ringRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const fineCursor = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!fineCursor || reduced) return;
    setEnabled(true);

    const handleMove = (e: MouseEvent) => {
      const t = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -50%)`;
      if (ringRef.current) ringRef.current.style.transform = t;
      if (glowRef.current) glowRef.current.style.transform = t;
    };
    window.addEventListener('mousemove', handleMove);
    return () => window.removeEventListener('mousemove', handleMove);
  }, []);

  if (!enabled) return null;

  return (
    <>
      <div
        ref={glowRef}
        aria-hidden
        className="pointer-events-none fixed left-0 top-0 z-40 h-28 w-28 rounded-full bg-terracotta-400/20 blur-2xl transition-transform duration-500 ease-out"
      />
      <div
        ref={ringRef}
        aria-hidden
        className="pointer-events-none fixed left-0 top-0 z-40 h-6 w-6 rounded-full border-2 border-terracotta-400/70 transition-transform duration-150 ease-out"
      />
    </>
  );
};
