import React, { useEffect, useState } from 'react';

const EXIT_MS = 200;

// Drop-in replacement for the old `{show && <div className="fixed inset-0 ...">}`
// pattern: same backdrop look, but the backdrop fades and the card rises in
// with a plain CSS transition (no animation library) — runs on the
// compositor, so it's cheap and reliable regardless of JS frame timing.
export const Modal: React.FC<{ show: boolean; children: React.ReactNode }> = ({ show, children }) => {
  const [mounted, setMounted] = useState(show);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (show) {
      setMounted(true);
      // A plain timer, not requestAnimationFrame: this only needs to run
      // after the "hidden" classes have painted once, and timers are not
      // tied to the display's frame callback the way rAF is.
      const id = setTimeout(() => setVisible(true), 10);
      return () => clearTimeout(id);
    }
    setVisible(false);
    const id = setTimeout(() => setMounted(false), EXIT_MS);
    return () => clearTimeout(id);
  }, [show]);

  if (!mounted) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm transition-opacity duration-200 ease-smooth ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div
        className={`transition-all duration-300 ease-smooth ${
          visible ? 'opacity-100 scale-100 translate-y-0' : 'opacity-0 scale-95 translate-y-3'
        }`}
      >
        {children}
      </div>
    </div>
  );
};
