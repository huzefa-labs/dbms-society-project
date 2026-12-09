import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../app/auth';
import {
  ShieldCheck, UserCheck, Wrench, AlertTriangle, LogIn, ArrowUpRight, Mail, Lock,
  FileText, CalendarCheck, Megaphone, CheckCircle2,
} from 'lucide-react';
import { CursorGlow } from '../../components/common/CursorGlow';
import { PortalLoadingScreen } from './PortalLoadingScreen';

export const LoginPage: React.FC = () => {
  const { login, setDemoSession } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [portalLoading, setPortalLoading] = useState(false);

  // A short beat between "authenticated" and "dashboard mounted" — kept brief
  // since real network latency (profile sync, dashboard data load) already
  // provides enough of a transition; this isn't worth adding to it.
  const enterPortal = () => {
    setPortalLoading(true);
    window.setTimeout(() => navigate('/'), 200);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setIsSubmitting(true);
    try {
      await login(email, password);
      enterPortal();
    } catch (err: any) {
      setErrorMsg(err.message || 'Login failed. Please verify credentials.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const [showStaffPicker, setShowStaffPicker] = useState(false);
  const [showResidentPicker, setShowResidentPicker] = useState(false);

  const residentOptions = [
    { key: 'resident', id: '11111111-1111-1111-1111-111111111111', auth_id: 'a1111111-1111-1111-1111-111111111111', full_name: 'Fahad Resident (Flat A-204)', email: 'resident@jauhar.com' },
    { key: 'resident-a101', id: '11111111-1111-1111-1111-111111111112', auth_id: 'a1111111-1111-1111-1111-111111111112', full_name: 'Ayesha Siddiqui (Flat A-101)', email: 'resident.a101@jauhar.com' },
    { key: 'resident-a102', id: '11111111-1111-1111-1111-111111111113', auth_id: 'a1111111-1111-1111-1111-111111111113', full_name: 'Bilquis Fatima (Flat A-102)', email: 'resident.a102@jauhar.com' },
    { key: 'resident-b101', id: '11111111-1111-1111-1111-111111111114', auth_id: 'a1111111-1111-1111-1111-111111111114', full_name: 'Danish Ahmed (Flat B-101)', email: 'resident.b101@jauhar.com' },
    { key: 'resident-b102', id: '11111111-1111-1111-1111-111111111115', auth_id: 'a1111111-1111-1111-1111-111111111115', full_name: 'Hina Malik (Flat B-102)', email: 'resident.b102@jauhar.com' },
    { key: 'resident-c201', id: '11111111-1111-1111-1111-111111111116', auth_id: 'a1111111-1111-1111-1111-111111111116', full_name: 'Kamran Yousuf (Flat C-201)', email: 'resident.c201@jauhar.com' },
  ];

  const fieldStaffOptions = [
    { key: 'field_staff', id: '33333333-3333-3333-3333-333333333333', auth_id: 'a3333333-3333-3333-3333-333333333333', full_name: 'Imran Khan (Electrician)', email: 'staff@jauhar.com' },
    { key: 'field_staff-electrician2', id: '33333333-3333-3333-3333-333333333338', auth_id: 'a3333333-3333-3333-3333-333333333338', full_name: 'Farhan Sheikh (Electrician)', email: 'staff.electrician2@jauhar.com' },
    { key: 'field_staff-water', id: '33333333-3333-3333-3333-333333333334', auth_id: 'a3333333-3333-3333-3333-333333333334', full_name: 'Ahmed Raza (Plumber)', email: 'staff.water@jauhar.com' },
    { key: 'field_staff-water2', id: '33333333-3333-3333-3333-333333333339', auth_id: 'a3333333-3333-3333-3333-333333333339', full_name: 'Rizwan Ali (Plumber)', email: 'staff.water2@jauhar.com' },
    { key: 'field_staff-gas', id: '33333333-3333-3333-3333-333333333335', auth_id: 'a3333333-3333-3333-3333-333333333335', full_name: 'Bilal Hussain (Gas Technician)', email: 'staff.gas@jauhar.com' },
    { key: 'field_staff-gas2', id: '33333333-3333-3333-3333-33333333333a', auth_id: 'a3333333-3333-3333-3333-33333333333a', full_name: 'Usman Tariq (Gas Technician)', email: 'staff.gas2@jauhar.com' },
    { key: 'field_staff-sewerage', id: '33333333-3333-3333-3333-333333333336', auth_id: 'a3333333-3333-3333-3333-333333333336', full_name: 'Kashif Iqbal (Sewerage Worker)', email: 'staff.sewerage@jauhar.com' },
    { key: 'field_staff-sewerage2', id: '33333333-3333-3333-3333-33333333333b', auth_id: 'a3333333-3333-3333-3333-33333333333b', full_name: 'Zeeshan Malik (Sewerage Worker)', email: 'staff.sewerage2@jauhar.com' },
    { key: 'field_staff-streetlight1', id: '33333333-3333-3333-3333-33333333333c', auth_id: 'a3333333-3333-3333-3333-33333333333c', full_name: 'Hamza Siddiqui (Streetlight Technician)', email: 'staff.streetlight1@jauhar.com' },
    { key: 'field_staff-streetlight2', id: '33333333-3333-3333-3333-33333333333d', auth_id: 'a3333333-3333-3333-3333-33333333333d', full_name: 'Junaid Baig (Streetlight Technician)', email: 'staff.streetlight2@jauhar.com' },
    { key: 'field_staff-general', id: '33333333-3333-3333-3333-333333333337', auth_id: 'a3333333-3333-3333-3333-333333333337', full_name: 'Waseem Akhtar (General Maintenance)', email: 'staff.general@jauhar.com' },
  ];

  // Quick Role Simulator (Generates verified demo token & profile)
  const handleQuickRole = async (role: 'complaint_officer' | 'administrator') => {
    const demoToken = 'demo-token-' + role;
    const demoProfiles = {
      complaint_officer: {
        id: '22222222-2222-2222-2222-222222222222',
        auth_user_id: 'a2222222-2222-2222-2222-222222222222',
        role: 'complaint_officer' as const,
        full_name: 'Tariq Mehmood (Complaint Officer)',
        email: 'officer@jauhar.com',
        is_active: true,
      },
      administrator: {
        id: '44444444-4444-4444-4444-444444444444',
        auth_user_id: 'a4444444-4444-4444-4444-444444444444',
        role: 'administrator' as const,
        full_name: 'Society Administrator',
        email: 'admin@jauhar.com',
        is_active: true,
      },
    };

    await setDemoSession(role, demoToken, demoProfiles[role]);
    enterPortal();
  };

  const handleQuickResident = async (opt: typeof residentOptions[0]) => {
    const demoToken = 'demo-token-' + opt.key;
    await setDemoSession('resident', demoToken, {
      id: opt.id,
      auth_user_id: opt.auth_id,
      role: 'resident',
      full_name: opt.full_name,
      email: opt.email,
      is_active: true,
    });
    enterPortal();
  };

  const handleQuickFieldStaff = async (opt: typeof fieldStaffOptions[0]) => {
    const demoToken = 'demo-token-' + opt.key;
    await setDemoSession('field_staff', demoToken, {
      id: opt.id,
      auth_user_id: opt.auth_id,
      role: 'field_staff',
      full_name: opt.full_name,
      email: opt.email,
      is_active: true,
    });
    enterPortal();
  };


  if (portalLoading) {
    return <PortalLoadingScreen />;
  }

  return (
    <div className="min-h-screen flex bg-white">
      {/* Left: brand/video panel — hidden below lg, this is where the theme actually lives now */}
      <div className="hidden md:flex md:w-1/2 relative overflow-hidden bg-slate-950">
        <div
          className="absolute inset-0 bg-cover bg-center animate-ken-burns opacity-60"
          style={{ backgroundImage: "url('/assets/society-bg.avif')" }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/60 to-slate-950/20" />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/40 via-transparent to-transparent" />

        <div className="relative z-10 flex flex-col justify-between w-full p-12 text-white">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl bg-forest-500/90 border border-forest-400/40 flex items-center justify-center font-bold text-white text-lg shadow-lg shadow-forest-950/40">
              DS
            </div>
            <span className="font-display font-semibold text-lg tracking-tight">Diamond Society</span>
          </div>

          <div className="max-w-md">
            <h1 className="font-display text-4xl font-semibold leading-tight tracking-tight">
              Running the society,<br />without the chaos.
            </h1>
            <p className="mt-4 text-sm text-slate-300 leading-relaxed">
              One portal for complaints, facility bookings, dues, visitor passes, and
              society-wide announcements — built for residents, staff, and management alike.
            </p>

            <div className="mt-8 space-y-3">
              {[
                { icon: FileText, text: 'Lodge and track complaints end-to-end' },
                { icon: CalendarCheck, text: 'Book shared facilities without the back-and-forth' },
                { icon: Megaphone, text: 'Society notices and polls everyone actually sees' },
              ].map((item, i) => (
                <div key={i} className="flex items-center gap-3 text-sm text-slate-200">
                  <span className="h-7 w-7 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                    <item.icon className="h-3.5 w-3.5 text-forest-300" />
                  </span>
                  {item.text}
                </div>
              ))}
            </div>
          </div>

          <p className="text-xs text-slate-400">Diamond Society, Karachi</p>
        </div>
      </div>

      {/* Right: form panel */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12 relative">
        <CursorGlow />
        <div className="w-full max-w-sm">
          <div className="md:hidden flex items-center gap-3 mb-8">
            <div className="h-11 w-11 rounded-xl bg-forest-600 flex items-center justify-center font-bold text-white text-lg shadow-sm">
              DS
            </div>
            <span className="font-display font-semibold text-lg text-slate-900 tracking-tight">Diamond Society</span>
          </div>

          <h2 className="font-display text-2xl font-semibold text-slate-900 tracking-tight">Sign in</h2>
          <p className="mt-1 text-sm text-slate-500">Welcome back — enter your details to continue.</p>

          {errorMsg && (
            <div className="mt-5 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-500" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider">
                Email Address
              </label>
              <div className="mt-1 relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="block w-full pl-9 pr-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 text-sm focus:ring-2 focus:ring-forest-500 focus:border-forest-500 transition-all"
                  placeholder="resident@example.com"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider">
                Password
              </label>
              <div className="mt-1 relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="block w-full pl-9 pr-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 text-sm focus:ring-2 focus:ring-forest-500 focus:border-forest-500 transition-all"
                  placeholder="••••••••"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="group w-full flex justify-center items-center gap-2 py-2.5 px-4 border border-transparent rounded-xl shadow-sm text-sm font-semibold text-white btn-sheen bg-forest-600 hover:bg-forest-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-forest-500 transition-all disabled:opacity-50"
            >
              {isSubmitting ? (
                <LogIn className="h-4 w-4" />
              ) : (
                <ArrowUpRight className="btn-arrow h-4 w-4" />
              )}
              {isSubmitting ? 'Authenticating...' : 'Sign In'}
            </button>
          </form>

          <div className="mt-5 text-center">
            <span className="text-xs text-slate-500">Don't have an account? </span>
            <Link to="/register" className="text-xs font-semibold text-forest-600 hover:text-forest-700 underline underline-offset-2">
              Create an account
            </Link>
          </div>

          {/* Quick Demo Role Switcher */}
          <div className="mt-8 border-t border-dashed border-slate-200 pt-6">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-forest-500" />
              Quick Role Preview & Verification
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setShowResidentPicker((v) => !v)}
                className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-forest-50 hover:border-forest-300 text-xs font-medium text-slate-700 hover:text-forest-700 transition-all"
              >
                <UserCheck className="h-4 w-4 text-forest-600" />
                <span>Resident</span>
              </button>

              <button
                type="button"
                onClick={() => handleQuickRole('complaint_officer')}
                className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-amber-50 hover:border-amber-300 text-xs font-medium text-slate-700 hover:text-amber-700 transition-all"
              >
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                <span>Officer</span>
              </button>

              <button
                type="button"
                onClick={() => setShowStaffPicker((v) => !v)}
                className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-300 text-xs font-medium text-slate-700 hover:text-indigo-700 transition-all"
              >
                <Wrench className="h-4 w-4 text-indigo-600" />
                <span>Field Staff</span>
              </button>

              <button
                type="button"
                onClick={() => handleQuickRole('administrator')}
                className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 hover:border-slate-400 text-xs font-medium text-slate-700 hover:text-slate-900 transition-all"
              >
                <ShieldCheck className="h-4 w-4 text-slate-500" />
                <span>Admin</span>
              </button>
            </div>

            {showResidentPicker && (
              <div className="mt-2 grid grid-cols-1 gap-1.5 p-2 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[10px] text-slate-400 px-1">Choose which resident to preview:</div>
                {residentOptions.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => handleQuickResident(opt)}
                    className="text-left px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 hover:bg-forest-50 hover:text-forest-700 transition-all"
                  >
                    {opt.full_name}
                  </button>
                ))}
              </div>
            )}

            {showStaffPicker && (
              <div className="mt-2 grid grid-cols-1 gap-1.5 p-2 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[10px] text-slate-400 px-1">Choose which field staff to preview:</div>
                {fieldStaffOptions.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => handleQuickFieldStaff(opt)}
                    className="text-left px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 transition-all"
                  >
                    {opt.full_name}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

