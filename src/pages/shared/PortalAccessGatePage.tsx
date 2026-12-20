/**
 * @file PortalAccessGatePage.tsx
 * @description Shared access-gate and security screens displayed before or during portal entry:
 * workspace loading spinner/card, suspended/inactive account notice, and forced first-login passcode modal.
 */

import React, { useState } from 'react';
import { IthutengCrestLogo } from '../../components/Illustrations';
import type { UserProfile } from '../../types/lms';

/**
 * Displayed while the PHP session and initial workspace data are loading.
 */
export function WorkspaceLoadingPage() {
  return (
    <div className="min-h-screen bg-[#F6F8FC] flex items-center justify-center p-6">
      <div className="bg-white border border-slate-200 rounded-2xl px-8 py-6 text-center space-y-2">
        <p className="font-display font-bold text-lg text-[#2457A6]">Ithuteng Extra Lessons</p>
        <p className="text-sm text-slate-500">Loading your learning workspace...</p>
      </div>
    </div>
  );
}

/**
 * Displayed when an authenticated user's account status is suspended or inactive.
 */
export function AccountInactivePage({
  profile,
  onSignOut,
}: {
  profile: UserProfile;
  onSignOut: () => Promise<void>;
}) {
  return (
    <div className="min-h-screen bg-[#F6F8FC] flex items-center justify-center p-6">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-8 text-center space-y-4">
        <IthutengCrestLogo className="w-20 h-20 mx-auto" />
        <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">
          Account {profile.status}
        </p>
        <h1 className="font-display text-xl font-bold text-[#26334A]">
          Access Temporarily Unavailable
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          Your Ithuteng Extra Lessons portal account ({profile.email}) is currently marked as{' '}
          <span className="font-semibold">{profile.status}</span>. Please contact the Administrator
          at 1029 Kokotela ANC, Lawley 2 for assistance.
        </p>
        <button
          type="button"
          onClick={() => void onSignOut()}
          className="w-full py-2.5 rounded-xl bg-[#2457A6] text-white text-sm font-medium hover:bg-[#1D4687] cursor-pointer"
        >
          Sign Out
        </button>
      </div>
    </div>
  );
}

/**
 * Modal forcing newly provisioned users (`mustChangePasscode === true`) to set a personal password.
 */
export function ForcedPasscodeModal({
  onSavePasscode,
}: {
  onSavePasscode: (newPassword: string) => Promise<void>;
}) {
  const [newPasscode, setNewPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [passcodeError, setPasscodeError] = useState<string | null>(null);
  const [savingPasscode, setSavingPasscode] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPasscode.length < 8 || !/[A-Za-z]/.test(newPasscode) || !/\d/.test(newPasscode)) {
      setPasscodeError('Passcode must be at least 8 characters and include letters and numbers.');
      return;
    }
    if (newPasscode !== confirmPasscode) {
      setPasscodeError('Passcodes do not match.');
      return;
    }
    setSavingPasscode(true);
    setPasscodeError(null);
    try {
      await onSavePasscode(newPasscode);
      setNewPasscode('');
      setConfirmPasscode('');
    } catch (err) {
      setPasscodeError(err instanceof Error ? err.message : 'Failed to update passcode.');
    } finally {
      setSavingPasscode(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
      >
        <div>
          <p className="text-xs font-medium text-[#25A89A]">Account Security Setup</p>
          <h2 className="font-display text-xl font-bold text-[#26334A] mt-1">
            Set Your Personal Learning Passcode
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            For your protection at Ithuteng Extra Lessons, please set a new personal passcode before
            entering your portal.
          </p>
        </div>
        {passcodeError && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
            {passcodeError}
          </p>
        )}
        <input
          type="password"
          required
          value={newPasscode}
          onChange={(e) => setNewPasscode(e.target.value)}
          placeholder="New personal password (min 8 chars, letters & numbers)"
          className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
        />
        <input
          type="password"
          required
          value={confirmPasscode}
          onChange={(e) => setConfirmPasscode(e.target.value)}
          placeholder="Confirm password"
          className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
        />
        <button
          type="submit"
          disabled={savingPasscode}
          className="w-full py-2.5 rounded-xl bg-[#2457A6] text-white text-sm font-medium hover:bg-[#1D4687] cursor-pointer disabled:opacity-60"
        >
          {savingPasscode ? 'Saving Passcode...' : 'Save & Enter Portal'}
        </button>
      </form>
    </div>
  );
}

/**
 * Shared top notification toast and unauthorized route alert banner rendered inside every portal page.
 */
export function PortalStatusBanners({
  liveNotifToast,
  routeAccessError,
  onOpenNotificationTab,
  onDismissToast,
  onDismissRouteError,
}: {
  liveNotifToast: { id: string; title: string; body: string; linkTab?: string } | null;
  routeAccessError: string | null;
  onOpenNotificationTab: (tab: string) => void;
  onDismissToast: () => void;
  onDismissRouteError: () => void;
}) {
  return (
    <>
      {liveNotifToast && (
        <div className="mb-4 bg-[#EBF2FC] border border-blue-200 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-sm text-[#26334A] shadow-sm">
          <div className="min-w-0">
            <p className="font-semibold text-xs text-[#2457A6]">New Notification</p>
            <p className="font-medium truncate">{liveNotifToast.title}</p>
            <p className="text-xs text-slate-600 line-clamp-2">{liveNotifToast.body}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {liveNotifToast.linkTab && (
              <button
                type="button"
                onClick={() => onOpenNotificationTab(liveNotifToast.linkTab || 'dashboard')}
                className="px-3 py-1.5 rounded-xl bg-[#2457A6] text-white text-xs font-medium hover:bg-[#1D4687] cursor-pointer"
              >
                Open
              </button>
            )}
            <button
              type="button"
              onClick={onDismissToast}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {routeAccessError && (
        <div className="mb-4 bg-red-50 border border-red-200 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-sm text-red-800">
          <span>{routeAccessError}</span>
          <button
            type="button"
            onClick={onDismissRouteError}
            className="text-xs font-semibold text-red-700 hover:underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}
    </>
  );
}
