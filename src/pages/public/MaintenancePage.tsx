import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  LockKeyhole,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { IthutengCrestLogo } from '../../components/Illustrations';
import type { MaintenanceConfig } from '../../types/lms';

interface MaintenancePageProps {
  config: MaintenanceConfig;
  affectedPageLabel?: string;
  onBackToDashboard?: () => void;
  onRefreshStatus?: () => Promise<void> | void;
  onAdminSignIn?: () => void;
  isAdminSignedIn?: boolean;
  onSignOut?: () => Promise<void>;
  previewMode?: boolean;
  onExitPreview?: () => void;
}

function computeCountdown(estimatedEnd?: string): {
  isFutureTimestamp: boolean;
  hours: string;
  minutes: string;
  seconds: string;
  formattedTarget: string | null;
} {
  if (!estimatedEnd || !estimatedEnd.trim()) {
    return {
      isFutureTimestamp: false,
      hours: '00',
      minutes: '00',
      seconds: '00',
      formattedTarget: null,
    };
  }

  const parsedMs = Date.parse(estimatedEnd);
  if (Number.isNaN(parsedMs)) {
    return {
      isFutureTimestamp: false,
      hours: '00',
      minutes: '00',
      seconds: '00',
      formattedTarget: estimatedEnd.trim(),
    };
  }

  const diffMs = parsedMs - Date.now();
  const formattedTarget = new Date(parsedMs).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  if (diffMs <= 0) {
    return {
      isFutureTimestamp: false,
      hours: '00',
      minutes: '00',
      seconds: '00',
      formattedTarget,
    };
  }

  const totalSec = Math.floor(diffMs / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;

  return {
    isFutureTimestamp: true,
    hours: String(h).padStart(2, '0'),
    minutes: String(m).padStart(2, '0'),
    seconds: String(s).padStart(2, '0'),
    formattedTarget,
  };
}

export function MaintenancePage({
  config,
  affectedPageLabel,
  onBackToDashboard,
  onRefreshStatus,
  onAdminSignIn,
  isAdminSignedIn = false,
  onSignOut,
  previewMode = false,
  onExitPreview,
}: MaintenancePageProps) {
  const [refreshing, setRefreshing] = useState(false);
  const [countdown, setCountdown] = useState(() => computeCountdown(config.estimatedEnd));

  useEffect(() => {
    setCountdown(computeCountdown(config.estimatedEnd));
    const timer = window.setInterval(() => {
      setCountdown(computeCountdown(config.estimatedEnd));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [config.estimatedEnd]);

  const handleRefresh = async () => {
    if (!onRefreshStatus) return;
    setRefreshing(true);
    try {
      await onRefreshStatus();
    } finally {
      window.setTimeout(() => setRefreshing(false), 450);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8FC] text-[#26334A] flex flex-col">
      {previewMode && onExitPreview && (
        <div className="bg-[#26334A] text-white px-4 sm:px-6 py-2.5 flex items-center justify-between gap-4 border-b border-slate-700">
          <p className="text-xs font-medium text-slate-200">
            Admin Preview Mode · Viewing Public Maintenance Screen
          </p>
          <button
            type="button"
            onClick={onExitPreview}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-[#26334A] text-xs font-semibold hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Settings</span>
          </button>
        </div>
      )}

      {/* Main Centered Maintenance Experience */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8 lg:p-12">
        <div className="w-full max-w-5xl bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs grid grid-cols-1 lg:grid-cols-12">
          {/* Left Deep Cobalt Campus Status Panel */}
          <div className="lg:col-span-5 bg-[#2457A6] text-white p-8 sm:p-10 flex flex-col justify-between gap-8 relative overflow-hidden">
            <svg
              aria-hidden="true"
              className="absolute inset-0 w-full h-full opacity-15 pointer-events-none"
              viewBox="0 0 400 480"
              fill="none"
            >
              <circle cx="330" cy="80" r="110" stroke="#FFC857" strokeWidth="1" strokeDasharray="6 6" />
              <circle cx="70" cy="400" r="95" stroke="#25A89A" strokeWidth="1.25" />
              <path d="M0 240 H400" stroke="white" strokeWidth="0.6" strokeDasharray="4 8" />
            </svg>

            <div className="relative z-10 flex items-center justify-between gap-3">
              <div className="inline-flex items-center justify-center bg-white rounded-2xl p-2.5 shadow-xs">
                <IthutengCrestLogo className="w-16 h-16" />
              </div>
              <div className="text-right">
                <p className="font-display font-bold text-sm text-white">Ithuteng LMS</p>
                <p className="text-[11px] text-blue-100">Lawley 2 · Campus 1824</p>
              </div>
            </div>

            {/* Maintenance Emblem + Countdown */}
            <div className="relative z-10 space-y-5 my-auto">
              <div className="w-14 h-14 rounded-2xl bg-white/12 border border-white/20 flex items-center justify-center">
                <Wrench className="w-7 h-7 text-[#FFC857]" />
              </div>

              {countdown.isFutureTimestamp ? (
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-[#FFC857]">
                    Estimated Return In
                  </p>
                  <div className="grid grid-cols-3 gap-2.5">
                    {[
                      { value: countdown.hours, label: 'Hours' },
                      { value: countdown.minutes, label: 'Minutes' },
                      { value: countdown.seconds, label: 'Seconds' },
                    ].map((unit) => (
                      <div
                        key={unit.label}
                        className="bg-white/10 border border-white/15 rounded-2xl px-3 py-3 text-center"
                      >
                        <p className="font-display text-2xl sm:text-3xl font-bold text-white tabular-nums leading-none">
                          {unit.value}
                        </p>
                        <p className="text-[10px] uppercase tracking-wider text-blue-100 mt-1.5">
                          {unit.label}
                        </p>
                      </div>
                    ))}
                  </div>
                  {countdown.formattedTarget && (
                    <p className="text-xs text-blue-100 pt-1">
                      Target completion: <span className="font-semibold text-white">{countdown.formattedTarget}</span>
                    </p>
                  )}
                </div>
              ) : countdown.formattedTarget ? (
                <div className="bg-white/10 border border-white/15 rounded-2xl p-4 space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-[#FFC857]">
                    Maintenance Window
                  </p>
                  <p className="text-sm font-semibold text-white">{countdown.formattedTarget}</p>
                </div>
              ) : (
                <p className="text-sm text-blue-100 leading-relaxed">
                  Our academic systems are undergoing scheduled improvements to keep learner records, lessons, and assessments fast and reliable.
                </p>
              )}
            </div>

            <div className="relative z-10 pt-4 border-t border-white/15 flex items-start gap-2 text-xs text-blue-100">
              <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#FFC857]" />
              <span>1029 Kokotela ANC, Lawley 2, South Africa, 1824</span>
            </div>
          </div>

          {/* Right Editorial Maintenance Details Column */}
          <div className="lg:col-span-7 p-7 sm:p-11 flex flex-col justify-center space-y-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#25A89A]">
                {affectedPageLabel
                  ? `${affectedPageLabel} · Maintenance`
                  : `${config.reason?.trim() || 'Scheduled Maintenance'} · Ithuteng Extra Lessons`}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#26334A] mt-1.5 leading-tight">
                {affectedPageLabel
                  ? `${affectedPageLabel} is currently being updated`
                  : config.title?.trim() || 'We are upgrading the Ithuteng Learning Portal'}
              </h1>
              <p className="text-sm sm:text-base text-slate-600 mt-3 leading-relaxed whitespace-pre-line">
                {config.message?.trim() ||
                  'Access for learners, parents, and teachers is temporarily paused while our administrator completes curriculum synchronization and storage upgrades. All coursework, marks, and study materials remain safely stored.'}
              </p>
            </div>

            {/* Key Status Guarantees (clean flat cells, no nested border clutter) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="bg-[#F6F8FC] rounded-2xl p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#26334A]">
                  <ShieldCheck className="w-4 h-4 text-[#25A89A]" />
                  <span>Records Protected</span>
                </div>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  All CAPS lessons, quiz attempts, attendance, and fee records are safely preserved.
                </p>
              </div>
              <div className="bg-[#F6F8FC] rounded-2xl p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#26334A]">
                  <Clock className="w-4 h-4 text-[#2457A6]" />
                  <span>Automatic Re-opening</span>
                </div>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Use Check Portal Status below to re-enter immediately once maintenance completes.
                </p>
              </div>
            </div>

            {/* Contact Strip */}
            {(config.contactEmail || config.contactPhone) && (
              <div className="border-t border-slate-100 pt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600">
                {config.contactEmail && (
                  <a
                    href={`mailto:${config.contactEmail}`}
                    className="inline-flex items-center gap-1.5 hover:text-[#2457A6] transition-colors"
                  >
                    <Mail className="w-3.5 h-3.5 text-[#2457A6]" />
                    <span>{config.contactEmail}</span>
                  </a>
                )}
                {config.contactPhone && (
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[#25A89A]" />
                    <span>{config.contactPhone}</span>
                  </span>
                )}
              </div>
            )}

            {/* Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-2.5">
                {onBackToDashboard && (
                  <button
                    type="button"
                    onClick={onBackToDashboard}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2457A6] text-white text-sm font-semibold hover:bg-[#1D4687] transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back to Dashboard</span>
                  </button>
                )}

                {onRefreshStatus && (
                  <button
                    type="button"
                    disabled={refreshing}
                    onClick={() => void handleRefresh()}
                    className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer ${
                      onBackToDashboard
                        ? 'border border-slate-200 text-[#26334A] hover:bg-slate-50'
                        : 'bg-[#2457A6] text-white hover:bg-[#1D4687]'
                    }`}
                  >
                    <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                    <span>{refreshing ? 'Checking...' : 'Check Status'}</span>
                  </button>
                )}

                {onSignOut && !isAdminSignedIn && (
                  <button
                    type="button"
                    onClick={() => void onSignOut()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <span>Sign Out</span>
                  </button>
                )}
              </div>

              {onAdminSignIn && !previewMode && (
                <button
                  type="button"
                  onClick={onAdminSignIn}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2457A6] hover:underline cursor-pointer"
                >
                  <LockKeyhole className="w-3.5 h-3.5" />
                  <span>{isAdminSignedIn ? 'Open Admin Portal' : 'Administrator Sign In'}</span>
                </button>
              )}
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
