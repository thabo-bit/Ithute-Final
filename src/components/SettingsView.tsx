import React, { useEffect, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  HardDriveUpload,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  UserCheck,
  Wand2,
} from 'lucide-react';
import { generateStrongPassword } from '../lib/authUtils';
import { parseApiJson } from '../lib/apiClient';
import {
  authFetch,
  refreshBackendJwt,
  subscribeBackendSession,
  type BackendSessionInfo,
} from '../lib/apiSession';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { PWAInstallButton } from './PWAInstallControls';
import { MaintenanceAdminView } from './MaintenanceAdminView';
import type { MaintenanceConfig, UserProfile, UserRole } from '../types/lms';

interface SettingsViewProps {
  profile: UserProfile;
  counts: {
    subjects: number;
    users: number;
    lessons: number;
    tasks: number;
    timetableSlots: number;
    chatRooms: number;
  };
  maintenanceConfig?: MaintenanceConfig | null;
  onSaveMaintenanceConfig?: (next: MaintenanceConfig) => Promise<void>;
  onPreview404Page?: () => void;
  onChangeAccountPassword: (newPassword: string, currentPassword?: string) => Promise<void>;
}

export function SettingsView({
  profile,
  counts,
  maintenanceConfig = null,
  onSaveMaintenanceConfig,
  onPreview404Page,
  onChangeAccountPassword,
}: SettingsViewProps) {
  const isAdmin = profile.role === 'admin';
  const isStaff = profile.role === 'admin' || profile.role === 'teacher';
  const { isInstalled } = usePWAInstall();

  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);

  const [storageStatus, setStorageStatus] = useState<{
    loading: boolean;
    configured: boolean;
  }>({
    loading: isStaff,
    configured: false,
  });

  const [activeSession, setActiveSession] = useState<BackendSessionInfo | null>(null);
  const [refreshingSession, setRefreshingSession] = useState(false);
  const [accountNotice, setAccountNotice] = useState<string | null>(null);
  const [accountError, setAccountError] = useState<string | null>(null);

  // Quick Add Account (Admin Only)
  const [customEmail, setCustomEmail] = useState('');
  const [customName, setCustomName] = useState('');
  const [customRole, setCustomRole] = useState<UserRole>('teacher');
  const [customPasscode, setCustomPasscode] = useState('');
  const [savingCustomUser, setSavingCustomUser] = useState(false);

  // Change Password
  const [currentPw, setCurrentPw] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [savingPin, setSavingPin] = useState(false);
  const [pinMsg, setPinMsg] = useState<string | null>(null);
  const [pinErr, setPinErr] = useState<string | null>(null);

  useEffect(() => {
    return subscribeBackendSession((session) => {
      setActiveSession(session);
    });
  }, []);

  useEffect(() => {
    if (!isStaff) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await authFetch('/api/videos/storage-status');
        const data = await parseApiJson<{ configured?: boolean }>(
          res,
          'Unable to check storage status'
        );
        if (!res.ok) throw new Error('Unable to check storage status');
        if (!cancelled) {
          setStorageStatus({
            loading: false,
            configured: Boolean(data.configured),
          });
        }
      } catch {
        if (!cancelled) {
          setStorageStatus((prev) => ({ ...prev, loading: false }));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isStaff]);

  const handleRefreshSession = async () => {
    setRefreshingSession(true);
    setAccountNotice(null);
    setAccountError(null);
    try {
      const next = await refreshBackendJwt();
      if (!next) {
        throw new Error('Could not refresh your session. Please sign in again.');
      }
      setAccountNotice('Your session has been refreshed.');
    } catch (err) {
      setAccountError(err instanceof Error ? err.message : 'Unable to refresh session.');
    } finally {
      setRefreshingSession(false);
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setAccountNotice(null);
    setAccountError(null);
    if (customPasscode.length < 8) {
      setAccountError('Password must be at least 8 characters long.');
      return;
    }
    setSavingCustomUser(true);
    try {
      const res = await authFetch('/api/auth/register-portal-user', {
        method: 'POST',
        body: JSON.stringify({
          email: customEmail.trim().toLowerCase(),
          fullName: customName.trim(),
          role: customRole,
          password: customPasscode,
        }),
      });
      const data = await parseApiJson<{ error?: string; email?: string; role?: string }>(
        res,
        'Unable to create account.'
      );
      if (!res.ok) {
        throw new Error(data.error || 'Unable to create account.');
      }
      setAccountNotice(
        `Account created for ${data.email || customEmail} (${data.role || customRole}).`
      );
      setCustomEmail('');
      setCustomName('');
      setCustomPasscode('');
    } catch (err) {
      setAccountError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setSavingCustomUser(false);
    }
  };

  const sendLocalPushAlert = async (title: string, body: string) => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const options: NotificationOptions = {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
    };
    if ('serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.ready;
        if (reg && 'showNotification' in reg) {
          await reg.showNotification(title, options);
          return;
        }
      } catch {
        // Fallback to Notification constructor
      }
    }
    new Notification(title, options);
  };

  const handleEnableNotifications = async () => {
    setNotifFeedback(null);
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifPermission('unsupported');
      setNotifFeedback('This browser does not support device notifications.');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
      if (perm === 'granted') {
        await sendLocalPushAlert(
          'Ithuteng Alerts Enabled',
          'You will receive notifications for new lessons, quizzes, messages, and fee updates.'
        );
        setNotifFeedback('Alerts are now turned on for this device.');
      } else if (perm === 'denied') {
        setNotifFeedback(
          'Notifications are blocked in your browser settings. Enable them there to receive alerts.'
        );
      }
    } catch {
      setNotifFeedback('Unable to enable notifications.');
    }
  };

  const handleTestNotification = async () => {
    setNotifFeedback(null);
    if (notifPermission !== 'granted') return;
    await sendLocalPushAlert(
      'Ithuteng Extra Lessons',
      'Test alert: your device is ready to receive updates.'
    );
    setNotifFeedback('Test alert sent to your device.');
  };

  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinMsg(null);
    setPinErr(null);
    if (pin.length < 8 || !/[A-Za-z]/.test(pin) || !/\d/.test(pin)) {
      setPinErr('Password must be at least 8 characters and include letters and numbers.');
      return;
    }
    if (pin !== confirmPin) {
      setPinErr('Passwords do not match.');
      return;
    }
    setSavingPin(true);
    try {
      await onChangeAccountPassword(pin, currentPw || undefined);
      setCurrentPw('');
      setPin('');
      setConfirmPin('');
      setPinMsg('Your password has been updated.');
    } catch (err) {
      setPinErr(err instanceof Error ? err.message : 'Failed to update password.');
    } finally {
      setSavingPin(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6">
        <p className="text-xs font-medium text-[#25A89A]">
          Ithuteng Extra Lessons · Lawley 2
        </p>
        <h1 className="font-display text-2xl font-bold text-[#26334A] mt-1">
          Settings
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Manage your password, notifications, mobile app{isAdmin ? ', and portal maintenance' : ''}.
        </p>
      </div>

      {/* Admin Maintenance Mode Control (Moved inside Settings) */}
      {isAdmin && onSaveMaintenanceConfig && (
        <MaintenanceAdminView
          config={maintenanceConfig}
          onSaveConfig={onSaveMaintenanceConfig}
          onPreview404Page={onPreview404Page}
        />
      )}

      {/* Account Profile & Password */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-[#2457A6]" />
            <h2 className="font-display font-semibold text-base text-[#26334A]">
              Your Account
            </h2>
          </div>
          <div className="divide-y divide-slate-100 text-sm">
            <div className="py-2.5 flex justify-between gap-4">
              <span className="text-slate-500">Full Name</span>
              <span className="font-medium text-[#26334A]">{profile.fullName}</span>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <span className="text-slate-500">Email Address</span>
              <span className="font-medium text-[#26334A] truncate">{profile.email}</span>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <span className="text-slate-500">Account Role</span>
              <span className="font-semibold text-[#2457A6] capitalize flex items-center gap-1">
                <ShieldCheck className="w-4 h-4" />
                {profile.role}
              </span>
            </div>
            {profile.grade && (
              <div className="py-2.5 flex justify-between gap-4">
                <span className="text-slate-500">Grade / Phase</span>
                <span className="font-medium text-[#26334A]">
                  {profile.grade}
                  {profile.schoolPhase ? ` · ${profile.schoolPhase}` : ''}
                </span>
              </div>
            )}
          </div>
          <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100">
            <span className="text-xs text-slate-500">
              {activeSession ? 'Signed in securely on this device' : 'Session unavailable'}
            </span>
            <button
              type="button"
              disabled={refreshingSession || !activeSession}
              onClick={() => void handleRefreshSession()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-[#26334A] hover:bg-slate-50 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshingSession ? 'animate-spin' : ''}`} />
              <span>{refreshingSession ? 'Refreshing...' : 'Refresh Session'}</span>
            </button>
          </div>
        </div>

        <form
          onSubmit={(e) => void handlePasscodeSubmit(e)}
          className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#25A89A]" />
              <h2 className="font-display font-semibold text-base text-[#26334A]">
                Change Password
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                const generated = generateStrongPassword(12);
                setPin(generated);
                setConfirmPin(generated);
                setShowPw(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#2457A6] text-[#2457A6] text-xs font-semibold hover:bg-[#EBF2FC] cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>Suggest Password</span>
            </button>
          </div>
          {pinMsg && (
            <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
              {pinMsg}
            </p>
          )}
          {pinErr && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
              {pinErr}
            </p>
          )}
          <input
            type={showPw ? 'text' : 'password'}
            value={currentPw}
            onChange={(e) => setCurrentPw(e.target.value)}
            placeholder="Current password"
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
          />
          <div className="relative">
            <input
              type={showPw ? 'text' : 'password'}
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="New password (min 8 chars, letters & numbers)"
              className="w-full rounded-xl border border-slate-200 pl-3.5 pr-10 py-2.5 text-sm font-mono"
            />
            <button
              type="button"
              onClick={() => setShowPw((p) => !p)}
              aria-label={showPw ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <input
            type={showPw ? 'text' : 'password'}
            value={confirmPin}
            onChange={(e) => setConfirmPin(e.target.value)}
            placeholder="Confirm new password"
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={savingPin}
              className="px-5 py-2.5 rounded-xl bg-[#2457A6] text-white text-sm font-medium hover:bg-[#1D4687] cursor-pointer disabled:opacity-60"
            >
              {savingPin ? 'Saving...' : 'Update Password'}
            </button>
            {pin && (
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(pin);
                  setPinMsg('Password copied to clipboard.');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 hover:text-[#2457A6] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Notifications & Mobile App */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-[#E8F7F5] text-[#25A89A] shrink-0">
              <BellRing className="w-5 h-5" />
            </div>
            <div className="flex-1">
              <h2 className="font-display font-semibold text-base text-[#26334A]">
                Device Notifications
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                Get alerts for new lessons, quizzes, messages, and fee reminders.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {notifPermission === 'granted' ? (
              <>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Alerts Enabled</span>
                </span>
                <button
                  type="button"
                  onClick={() => void handleTestNotification()}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#26334A] hover:bg-slate-50 cursor-pointer"
                >
                  Send Test Alert
                </button>
              </>
            ) : notifPermission === 'unsupported' ? (
              <span className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-xs font-semibold">
                Not supported on this browser
              </span>
            ) : (
              <button
                type="button"
                onClick={() => void handleEnableNotifications()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2457A6] text-white text-xs font-semibold hover:bg-[#1D4687] cursor-pointer"
              >
                <BellRing className="w-4 h-4" />
                <span>
                  {notifPermission === 'denied' ? 'Try Again' : 'Turn On Notifications'}
                </span>
              </button>
            )}
          </div>

          {notifFeedback && (
            <p className="text-xs bg-[#F6F8FC] border border-slate-200 text-[#26334A] rounded-xl px-3.5 py-2.5">
              {notifFeedback}
            </p>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-[#EBF2FC] text-[#2457A6] shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-semibold text-base text-[#26334A]">
                Install on Phone or Computer
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                {isInstalled
                  ? 'Ithuteng Extra Lessons is installed on this device.'
                  : 'Add Ithuteng Extra Lessons to your home screen for quick, full-screen access.'}
              </p>
            </div>
          </div>

          <div>
            {isInstalled ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                <span>Installed on Device</span>
              </span>
            ) : (
              <PWAInstallButton variant="teal" showFallbackGuide />
            )}
          </div>
        </div>
      </div>

      {/* Admin Quick Stats & Add User */}
      {isAdmin && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-semibold text-base text-[#26334A]">
                Portal Overview &amp; Quick Account Setup
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Quickly create a login for a teacher, learner, parent, or administrator.
              </p>
            </div>
            {isStaff && (
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  storageStatus.loading
                    ? 'bg-slate-100 text-slate-500'
                    : storageStatus.configured
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-50 text-amber-800'
                }`}
              >
                <HardDriveUpload className="w-3.5 h-3.5" />
                <span>
                  {storageStatus.loading
                    ? 'Checking storage...'
                    : storageStatus.configured
                    ? 'File & Video Storage Ready'
                    : 'Storage Needs Setup'}
                </span>
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Subjects', val: counts.subjects },
              { label: 'People', val: counts.users },
              { label: 'Lessons', val: counts.lessons },
              { label: 'Study Tasks', val: counts.tasks },
              { label: 'Timetable Slots', val: counts.timetableSlots },
              { label: 'Message Groups', val: counts.chatRooms },
            ].map((item) => (
              <div key={item.label} className="bg-[#F6F8FC] rounded-xl p-3">
                <p className="text-[11px] text-slate-500">{item.label}</p>
                <p className="font-display text-lg font-bold text-[#26334A] mt-0.5 tabular-nums">
                  {item.val}
                </p>
              </div>
            ))}
          </div>

          {accountNotice && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{accountNotice}</span>
            </div>
          )}

          {accountError && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-xs">
              {accountError}
            </div>
          )}

          <form
            onSubmit={(e) => void handleCreateAccount(e)}
            className="border-t border-slate-100 pt-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#26334A]">Create New Account</p>
              <button
                type="button"
                onClick={() => setCustomPasscode(generateStrongPassword(12))}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#2457A6] hover:underline cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Suggest Password</span>
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <input
                type="email"
                required
                value={customEmail}
                onChange={(e) => setCustomEmail(e.target.value)}
                placeholder="Email address"
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Full name"
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <select
                value={customRole}
                onChange={(e) => setCustomRole(e.target.value as UserRole)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
              >
                <option value="teacher">Teacher</option>
                <option value="learner">Learner</option>
                <option value="parent">Parent</option>
                <option value="admin">Admin</option>
              </select>
              <input
                type="text"
                required
                value={customPasscode}
                onChange={(e) => setCustomPasscode(e.target.value)}
                placeholder="Password (min 8 chars)"
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono"
              />
              <button
                type="submit"
                disabled={savingCustomUser}
                className="px-4 py-2 rounded-xl bg-[#2457A6] text-white text-xs font-semibold hover:bg-[#1D4687] cursor-pointer disabled:opacity-60"
              >
                {savingCustomUser ? 'Creating...' : 'Create Account'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Teacher File Storage Readiness */}
      {isStaff && !isAdmin && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#E8F7F5] text-[#25A89A] shrink-0">
              <HardDriveUpload className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-semibold text-sm text-[#26334A]">
                File &amp; Video Uploads
              </h2>
              <p className="text-xs text-slate-600">
                Upload PDF textbooks, worksheets, images, and videos for your learners.
              </p>
            </div>
          </div>
          <span
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 ${
              storageStatus.loading
                ? 'bg-slate-100 text-slate-500'
                : storageStatus.configured
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-amber-50 text-amber-800'
            }`}
          >
            {storageStatus.loading
              ? 'Checking...'
              : storageStatus.configured
              ? 'Ready'
              : 'Pending Setup'}
          </span>
        </div>
      )}
    </div>
  );
}
