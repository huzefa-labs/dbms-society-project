import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../app/auth';
import { CursorGlow } from '../common/CursorGlow';
import { YouTubeBackground } from '../common/YouTubeBackground';
import { NotificationBell } from '../common/NotificationBell';
import {
  AlertTriangle,
  BarChart3,
  CalendarCheck,
  FileText,
  LogOut,
  Users,
  Wrench,
} from 'lucide-react';

export const AppLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { profile, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItems = [
    // Resident routes
    { path: '/resident', label: 'Overview', icon: FileText, roles: ['resident'] },
    // Officer routes
    { path: '/officer', label: 'Triage & Incidents', icon: AlertTriangle, roles: ['complaint_officer', 'administrator'] },
    // Staff routes
    { path: '/staff', label: 'My Assignments', icon: Wrench, roles: ['field_staff'] },
    // Admin routes
    { path: '/admin', label: 'Society & Users', icon: Users, roles: ['administrator'] },
    // Reports routes
    { path: '/reports', label: 'Analytics & KPIs', icon: BarChart3, roles: ['complaint_officer', 'administrator'] },
    // Facility booking routes — approvals are an administrative function, not
    // something complaint officers handle, so they have no link to it at all.
    { path: '/bookings', label: 'Book a Facility', icon: CalendarCheck, roles: ['resident', 'administrator'] },
  ];

  const allowedNav = navItems.filter((item) => profile && item.roles.includes(profile.role));

  const formatRole = (role?: string) => {
    if (!role) return '';
    return role.replace(/_/g, ' ').toUpperCase();
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 relative overflow-hidden">
      <CursorGlow />
      {/* Real society/drone footage, played through YouTube's own embed player —
          muted, looped, slowed down, and faded back so it reads as ambient
          motion behind the cards rather than something demanding attention. */}
      <YouTubeBackground videoId="8jT9ygmMvMg" opacity={0.3} playbackRate={0.75} />
      {/* Ambient floating color accents — decorative, behind all content */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden -z-0">
        <div className="absolute -top-24 -left-24 h-96 w-96 rounded-full bg-forest-300/30 blur-3xl animate-float-slow" />
        <div className="absolute top-1/3 -right-32 h-[28rem] w-[28rem] rounded-full bg-amber-200/35 blur-3xl animate-float-slow-reverse" />
        <div className="absolute bottom-0 left-1/4 h-72 w-72 rounded-full bg-rose-200/25 blur-3xl animate-float-slow" />
      </div>

      {/* Top Header — floating glass bar */}
      <header className="sticky top-3 z-30 px-3 sm:px-4 lg:px-6 pt-3">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between rounded-2xl bg-slate-900/75 backdrop-blur-xl border border-white/10 shadow-xl shadow-slate-900/20 text-white">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-forest-600 flex items-center justify-center font-bold text-white shadow-inner">
              DS
            </div>
            <div>
              <span className="font-display font-semibold text-base sm:text-lg tracking-tight block">
                Diamond Society
              </span>
              <span className="text-xs text-slate-400 block -mt-1 font-mono">
                Complaint Management System
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {profile && (
              <div className="text-right hidden sm:block">
                <div className="text-sm font-medium text-slate-200">{profile.full_name}</div>
                <div className="text-xs font-semibold text-forest-400 uppercase tracking-wider">
                  {formatRole(profile.role)}
                </div>
              </div>
            )}

            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-white/10 hover:bg-white/20 rounded-md transition-colors border border-white/10"
              title="Sign Out"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Body */}
      <div className="relative z-10 flex-1 flex max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 gap-6">
        {/* Navigation Sidebar */}
        <aside className="w-56 shrink-0 hidden md:block">
          <nav className="space-y-1 sticky top-24">
            {allowedNav.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-all duration-300 ease-smooth ${
                    isActive
                      ? 'bg-forest-600 text-white shadow-lg shadow-forest-900/25'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white hover:shadow-md hover:translate-x-0.5'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
            <div className="pt-1 mt-1 border-t border-slate-200/70">
              <NotificationBell />
            </div>
          </nav>
        </aside>

        {/* Dynamic Content Pane */}
        <main className="flex-1 min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
};
