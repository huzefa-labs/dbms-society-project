import React from 'react';

// Shown for a brief, deliberate beat right after authentication succeeds,
// before the app mounts the real dashboard. Kept restrained and realistic:
// a slow fade/scale on the mark, a single indeterminate progress sweep,
// no bounce/elastic/spring easing anywhere.
export const PortalLoadingScreen: React.FC<{ label?: string }> = ({ label = 'Loading your portal' }) => {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950 animate-fade-in">
      <div className="h-14 w-14 rounded-2xl bg-terracotta-500/90 border border-terracotta-400/40 flex items-center justify-center font-bold text-white text-2xl shadow-lg shadow-terracotta-950/40 animate-portal-mark">
        DS
      </div>
      <p className="mt-5 text-sm font-medium text-slate-300 tracking-wide">{label}&hellip;</p>
      <div className="mt-4 h-0.5 w-40 bg-slate-800 rounded-full overflow-hidden">
        <div className="h-full w-1/3 bg-terracotta-500 rounded-full animate-portal-sweep" />
      </div>
    </div>
  );
};
