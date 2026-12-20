import React from 'react';
import {
  ArrowLeft,
  BookOpen,
  CalendarClock,
  Compass,
  Home,
  LogIn,
  MapPin,
} from 'lucide-react';
import { IthutengCrestLogo } from '../../components/Illustrations';

interface NotFoundPageProps {
  requestedPath: string;
  isAuthenticated: boolean;
  onGoHome: () => void;
  onGoToLogin?: () => void;
  onNavigateTab?: (tab: 'dashboard' | 'subjects' | 'timetable' | 'help') => void;
  previewMode?: boolean;
  onExitPreview?: () => void;
}

export function NotFoundPage({
  requestedPath,
  isAuthenticated,
  onGoHome,
  onGoToLogin,
  onNavigateTab,
  previewMode = false,
  onExitPreview,
}: NotFoundPageProps) {
  const displayPath = requestedPath || '/unknown-route';

  return (
    <div className="min-h-screen bg-[#F6F8FC] text-[#26334A] flex flex-col">
      {previewMode && onExitPreview && (
        <div className="bg-[#26334A] text-white px-4 sm:px-6 py-2.5 flex items-center justify-between gap-4 border-b border-slate-700">
          <p className="text-xs font-medium text-slate-200">
            Admin Preview Mode · Viewing Public 404 Not Found Screen
          </p>
          <button
            type="button"
            onClick={onExitPreview}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-[#26334A] text-xs font-semibold hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Maintenance Console</span>
          </button>
        </div>
      )}

      {/* Top Campus Bar */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onGoHome}
            className="flex items-center gap-3 text-left cursor-pointer group"
          >
            <IthutengCrestLogo className="w-9 h-9 shrink-0" />
            <div>
              <p className="font-display font-bold text-sm text-[#2457A6] group-hover:text-[#1D4687] transition-colors">
                Ithuteng Extra Lessons
              </p>
              <p className="text-[11px] text-slate-500">
                Lawley 2 · CAPS Portal (Grade R – Grade 12)
              </p>
            </div>
          </button>

          <div className="flex items-center gap-2.5">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={onGoHome}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2457A6] text-white text-xs font-semibold hover:bg-[#1D4687] transition-colors cursor-pointer"
              >
                <Home className="w-3.5 h-3.5" />
                <span>Dashboard</span>
              </button>
            ) : (
              onGoToLogin && (
                <button
                  type="button"
                  onClick={onGoToLogin}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2457A6] text-white text-xs font-semibold hover:bg-[#1D4687] transition-colors cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Portal Sign In</span>
                </button>
              )
            )}
          </div>
        </div>
      </header>

      {/* Main Split Architectural 404 Canvas */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8 lg:p-12">
        <div className="w-full max-w-5xl bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs grid grid-cols-1 lg:grid-cols-12">
          {/* Left Focal Graphic Column */}
          <div className="lg:col-span-5 bg-[#2457A6] text-white p-8 sm:p-10 flex flex-col justify-between gap-8 relative overflow-hidden">
            {/* Subtle architectural grid lines */}
            <svg
              aria-hidden="true"
              className="absolute inset-0 w-full h-full opacity-15 pointer-events-none"
              viewBox="0 0 400 480"
              fill="none"
            >
              <defs>
                <pattern id="notfound-grid" width="32" height="32" patternUnits="userSpaceOnUse">
                  <path d="M 32 0 L 0 0 0 32" stroke="white" strokeWidth="0.75" />
                </pattern>
              </defs>
              <rect width="400" height="480" fill="url(#notfound-grid)" />
              <circle cx="310" cy="95" r="88" stroke="#FFC857" strokeWidth="1" strokeDasharray="5 5" />
              <circle cx="80" cy="390" r="110" stroke="#25A89A" strokeWidth="1" />
            </svg>

            <div className="relative z-10 flex items-center justify-between">
              <div className="inline-flex items-center justify-center bg-white rounded-2xl p-2.5 shadow-xs">
                <IthutengCrestLogo className="w-14 h-14" />
              </div>
              <span className="font-mono text-xs tracking-widest uppercase text-blue-100">
                HTTP 404
              </span>
            </div>

            <div className="relative z-10 my-auto py-4">
              <p className="font-display text-7xl sm:text-8xl font-extrabold tracking-tight leading-none text-white tabular-nums">
                404
              </p>
              <div className="mt-4 h-px w-20 bg-[#FFC857]" />
              <p className="mt-4 text-sm font-medium text-blue-100 leading-relaxed">
                Uncharted corridor. The lesson, portal module, or page address you entered is not registered on this campus route map.
              </p>
            </div>

            <div className="relative z-10 pt-4 border-t border-white/15 flex items-start gap-2 text-xs text-blue-100">
              <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#FFC857]" />
              <span>1029 Kokotela ANC, Lawley 2, South Africa, 1824</span>
            </div>
          </div>

          {/* Right Editorial Guidance & Recovery Column */}
          <div className="lg:col-span-7 p-7 sm:p-11 flex flex-col justify-center space-y-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#25A89A]">
                Route Not Found · Navigation Assistance
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#26334A] mt-1.5 leading-tight">
                We could not find that page
              </h1>
              <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">
                The link may have been mistyped, moved during a curriculum update, or require signing in to an authorized role workspace.
              </p>
            </div>

            {/* Requested Path Indicator */}
            <div className="bg-[#F6F8FC] border border-slate-200 rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                  Requested Address
                </p>
                <p className="font-mono text-xs sm:text-sm font-semibold text-[#26334A] truncate mt-0.5">
                  {displayPath}
                </p>
              </div>
              <Compass className="w-5 h-5 text-[#2457A6] shrink-0" />
            </div>

            {/* Primary Actions */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onGoHome}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#2457A6] text-white text-sm font-semibold hover:bg-[#1D4687] transition-colors cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>{isAuthenticated ? 'Return to Dashboard' : 'Back to Campus Overview'}</span>
              </button>

              {!isAuthenticated && onGoToLogin && (
                <button
                  type="button"
                  onClick={onGoToLogin}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-slate-200 bg-white text-[#26334A] text-sm font-semibold hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <LogIn className="w-4 h-4 text-[#25A89A]" />
                  <span>Sign In to Account</span>
                </button>
              )}
            </div>

            {/* Helpful Quick Links */}
            <div className="pt-4 border-t border-slate-100 space-y-2.5">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Helpful Destinations
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => (onNavigateTab ? onNavigateTab('subjects') : onGoHome())}
                  className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 hover:border-[#2457A6]/40 hover:bg-[#F6F8FC] transition-colors text-left cursor-pointer"
                >
                  <BookOpen className="w-4 h-4 text-[#2457A6] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-[#26334A]">Lessons &amp; Library</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      CAPS study notes, PDFs &amp; video lessons
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => (onNavigateTab ? onNavigateTab('timetable') : onGoHome())}
                  className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 hover:border-[#25A89A]/50 hover:bg-[#F6F8FC] transition-colors text-left cursor-pointer"
                >
                  <CalendarClock className="w-4 h-4 text-[#25A89A] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-[#26334A]">Timetable &amp; Schedule</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Weekly Lawley 2 class &amp; extra lesson times
                    </p>
                  </div>
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="py-4 px-6 text-center text-xs text-slate-500 border-t border-slate-200 bg-white">
        Ithuteng Extra Lessons · Learn Today. Lead Tomorrow.
      </footer>
    </div>
  );
}
