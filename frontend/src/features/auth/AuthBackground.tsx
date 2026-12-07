import React from 'react';
import { CursorGlow } from '../../components/common/CursorGlow';

// Shared backdrop for the Login/Register screens: a slow, subtle Ken Burns
// zoom on the society photo, faded in on open, kept low-opacity behind a
// dark overlay so form text stays readable.
export const AuthBackground: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <div className="min-h-screen flex flex-col justify-center py-12 sm:px-6 lg:px-8 relative overflow-hidden bg-slate-950">
      <CursorGlow />
      <div
        className="absolute inset-0 bg-cover bg-center bg-no-repeat animate-ken-burns animate-fade-in opacity-25"
        style={{ backgroundImage: "url('/assets/society-bg.avif')" }}
      />
      {/* Dark overlay for contrast, lighter than before so the photo still reads through */}
      <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-[2px]" />

      <div className="relative z-10 animate-fade-in-up">{children}</div>
    </div>
  );
};
