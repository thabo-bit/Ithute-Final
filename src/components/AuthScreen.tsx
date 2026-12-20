import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Wand2,
  X,
} from 'lucide-react';
import {
  ADMIN_BOOTSTRAP_EMAIL,
  generateStrongPassword,
  isBootstrapAdminEmail,
} from '../lib/authUtils';
import { getApiMisconfigurationMessage, isApiBaseConfigured } from '../lib/apiClient';
import { IthutengCrestLogo, MOTIVATIONAL_QUOTES } from './Illustrations';
import { PWAInstallButton } from './PWAInstallControls';

interface AuthScreenProps {
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onSendPasswordReset: (email: string) => Promise<void>;
  onCreateBootstrapAdmin: (email: string, fullName: string, password: string) => Promise<void>;
  loading: boolean;
  error: string | null;
  onBackToOverview?: () => void;
}

export function AuthScreen({
  onEmailSignIn,
  onSendPasswordReset,
  onCreateBootstrapAdmin,
  loading,
  error,
  onBackToOverview,
}: AuthScreenProps) {
  const [quoteIdx] = useState(() => Math.floor(Math.random() * MOTIVATIONAL_QUOTES.length));
  const quote = MOTIVATIONAL_QUOTES[quoteIdx];

  const [mode, setMode] = useState<'login' | 'reset' | 'admin_setup'>('login');

  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('Ithuteng Administrator');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submittingAction, setSubmittingAction] = useState(false);
  const [dismissedError, setDismissedError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  const rawError = localError || error;
  const displayedError = rawError && rawError !== dismissedError ? rawError : null;

  useEffect(() => {
    if (!rawError) {
      setDismissedError(null);
      return;
    }
    setDismissedError(null);
    setShakeKey((k) => k + 1);
    const timer = window.setTimeout(() => {
      setDismissedError(rawError);
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [rawError]);

  const switchMode = (next: 'login' | 'reset' | 'admin_setup') => {
    setMode(next);
    setLocalError(null);
    setNotice(null);
    if (next === 'admin_setup') {
      setEmail(ADMIN_BOOTSTRAP_EMAIL);
      setFullName('Ithuteng Administrator');
      setPassword('');
      setConfirmPassword('');
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setNotice(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setLocalError('Please enter your assigned email address.');
      return;
    }

    if (mode === 'reset') {
      setSubmittingAction(true);
      try {
        await onSendPasswordReset(cleanEmail);
        setNotice(
          `If ${cleanEmail} is registered on the server, password reset instructions have been sent.`
        );
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : 'Unable to send password reset email.');
      } finally {
        setSubmittingAction(false);
      }
      return;
    }

    if (mode === 'admin_setup') {
      if (!isBootstrapAdminEmail(cleanEmail)) {
        setLocalError(
          `Only the designated Administrator email (${ADMIN_BOOTSTRAP_EMAIL}) can initialize the admin account.`
        );
        return;
      }
      if (!fullName.trim()) {
        setLocalError('Please enter the administrator full name.');
        return;
      }
      if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
        setLocalError('Admin password must be at least 8 characters and contain letters and numbers.');
        return;
      }
      if (password !== confirmPassword) {
        setLocalError('Passwords do not match.');
        return;
      }
      setSubmittingAction(true);
      try {
        await onCreateBootstrapAdmin(cleanEmail, fullName.trim(), password);
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : 'Unable to create admin account.');
      } finally {
        setSubmittingAction(false);
      }
      return;
    }

    if (!password) {
      setLocalError('Please enter your password.');
      return;
    }

    try {
      await onEmailSignIn(cleanEmail, password);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Sign-in failed.');
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8FC] text-[#26334A] flex flex-col">
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
          {/* Left Institutional Crest & Identity Panel */}
          <div className="lg:col-span-5 bg-[#2457A6] text-white p-7 sm:p-9 flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div className="inline-flex items-center justify-center bg-white rounded-2xl p-3 shadow-xs">
                <IthutengCrestLogo className="w-24 h-24 sm:w-28 sm:h-28" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                  Ithuteng Extra Lessons
                </h1>
                <p className="text-sm font-medium text-[#FFC857] mt-1">
                  Learn Today. Lead Tomorrow.
                </p>
              </div>
              <p className="text-xs text-blue-100 leading-relaxed">
                South African CAPS Learning Portal for Foundation, Intermediate, Senior, and FET Phases (Grade R – Grade 12).
              </p>
            </div>

            <div className="space-y-3 border-t border-white/15 pt-4 text-xs text-blue-100">
              <p className="italic text-white/95">“{quote}”</p>
              <div className="flex items-start gap-2 text-[11px] text-blue-100">
                <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#FFC857]" />
                <span>1029 Kokotela ANC, Lawley 2, Lawley, South Africa, 1824</span>
              </div>
            </div>
          </div>

          {/* Right Sign In Form Panel */}
          <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-center space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {onBackToOverview ? (
                <button
                  type="button"
                  onClick={onBackToOverview}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#2457A6] transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Ithuteng Overview</span>
                </button>
              ) : (
                <span />
              )}
              <PWAInstallButton compact variant="outline" showFallbackGuide />
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#25A89A]">
                {mode === 'admin_setup'
                  ? 'Administrator Bootstrap'
                  : 'Authorized Portal Sign In'}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#26334A] mt-1">
                {mode === 'reset'
                  ? 'Reset your password'
                  : mode === 'admin_setup'
                  ? 'Create Admin Login'
                  : 'Sign in to your account'}
              </h2>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                {mode === 'reset'
                  ? 'Enter your assigned email address to receive a password reset link.'
                  : mode === 'admin_setup'
                  ? `Initialize the primary Administrator account (${ADMIN_BOOTSTRAP_EMAIL}).`
                  : 'Sign in with the email and password issued by your Ithuteng Administrator.'}
              </p>
            </div>

            {!isApiBaseConfigured() && (
              <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-3 text-xs flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                <span>{getApiMisconfigurationMessage()}</span>
              </div>
            )}

            <AnimatePresence mode="wait">
              {displayedError && (
                <motion.div
                  key={`err-${shakeKey}`}
                  initial={{ opacity: 0, y: -10, scale: 0.98 }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    scale: 1,
                    x: [0, -6, 6, -4, 4, 0],
                  }}
                  exit={{ opacity: 0, y: -8, scale: 0.98 }}
                  transition={{ duration: 0.35, ease: 'easeOut' }}
                  role="alert"
                  className="bg-[#26334A] text-white rounded-2xl px-4 py-3.5 text-xs sm:text-sm flex items-start justify-between gap-3 shadow-md border border-slate-700/60"
                >
                  <div className="flex items-start gap-2.5">
                    <span className="p-1 rounded-lg bg-red-500/20 text-red-300 shrink-0 mt-0.5">
                      <ShieldAlert className="w-4 h-4" />
                    </span>
                    <div className="space-y-0.5">
                      <p className="font-semibold text-white text-xs">Unable to sign in</p>
                      <p className="text-slate-200 text-xs leading-relaxed">{displayedError}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Dismiss alert"
                    onClick={() => {
                      setDismissedError(rawError);
                      setLocalError(null);
                    }}
                    className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence initial={false}>
              {notice && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 text-xs sm:text-sm flex items-start gap-2.5"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                  <span>{notice}</span>
                </motion.div>
              )}
            </AnimatePresence>

            <form onSubmit={(e) => void handleFormSubmit(e)} className="space-y-3.5">
              {mode === 'admin_setup' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Administrator Full Name
                  </label>
                  <div className="relative">
                    <UserCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ithuteng Administrator"
                      className="w-full rounded-xl border border-slate-200 pl-10 pr-3.5 py-2.5 text-sm focus:outline-none focus:border-[#2457A6]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    readOnly={mode === 'admin_setup'}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="learner@ithuteng.co.za"
                    className={`w-full rounded-xl border border-slate-200 pl-10 pr-3.5 py-2.5 text-sm focus:outline-none focus:border-[#2457A6] ${
                      mode === 'admin_setup' ? 'bg-slate-50 text-slate-700' : ''
                    }`}
                  />
                </div>
              </div>

              {mode !== 'reset' && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-slate-600">
                      {mode === 'admin_setup'
                        ? 'Admin Password (min 8 chars, letters & numbers)'
                        : 'Password'}
                    </label>
                    {mode === 'login' ? (
                      <button
                        type="button"
                        onClick={() => switchMode('reset')}
                        className="text-xs font-medium text-[#2457A6] hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const generated = generateStrongPassword(12);
                            setPassword(generated);
                            setConfirmPassword(generated);
                            setShowPassword(true);
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#2457A6] hover:underline cursor-pointer"
                        >
                          <Wand2 className="w-3.5 h-3.5" />
                          <span>Generate Passcode</span>
                        </button>
                        {password && (
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard.writeText(password);
                              setNotice('Generated passcode copied to clipboard.');
                            }}
                            className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-[#2457A6] cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            <span>Copy</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete={mode === 'admin_setup' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        mode === 'admin_setup'
                          ? 'Create or generate admin password'
                          : 'Enter your issued password'
                      }
                      className="w-full rounded-xl border border-slate-200 pl-10 pr-10 py-2.5 text-sm font-mono focus:outline-none focus:border-[#2457A6]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {mode === 'admin_setup' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Confirm Passcode
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter passcode"
                      className="w-full rounded-xl border border-slate-200 pl-10 pr-3.5 py-2.5 text-sm font-mono focus:outline-none focus:border-[#2457A6]"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || submittingAction}
                className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-xl bg-[#2457A6] text-white font-medium text-sm hover:bg-[#1D4687] transition-colors disabled:opacity-60 cursor-pointer"
              >
                {mode === 'admin_setup' ? (
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                ) : (
                  <KeyRound className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {mode === 'reset'
                    ? submittingAction
                      ? 'Sending Reset Link...'
                      : 'Send Password Reset Email'
                    : mode === 'admin_setup'
                    ? submittingAction
                      ? 'Creating Admin User...'
                      : 'Create Admin User'
                    : loading
                    ? 'Signing In...'
                    : 'Sign In with Email & Password'}
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>

              {mode !== 'login' && (
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="w-full text-center text-xs font-medium text-slate-600 hover:text-[#2457A6] cursor-pointer"
                >
                  Back to Email &amp; Password Sign In
                </button>
              )}
            </form>

            <div className="bg-[#F6F8FC] border border-slate-200 rounded-xl p-3.5 flex items-start gap-3">
              <Lock className="w-4 h-4 text-[#2457A6] shrink-0 mt-0.5" />
              <div className="text-xs text-slate-600 leading-relaxed flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-[#26334A]">Closed Institutional Enrolment</p>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('admin_setup')}
                      className="text-[11px] font-semibold text-[#2457A6] hover:underline cursor-pointer"
                    >
                      First-Time Admin Setup
                    </button>
                  )}
                </div>
                <p className="mt-0.5">
                  There is no public registration. New learner, parent, and teacher accounts and passwords are created exclusively by the Ithuteng Administrator at Lawley 2.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="py-4 px-6 text-center text-xs text-slate-500">
        Ithuteng Extra Lessons · 1029 Kokotela ANC, Lawley 2, South Africa, 1824 · Learn Today. Lead Tomorrow.
      </footer>
    </div>
  );
}
