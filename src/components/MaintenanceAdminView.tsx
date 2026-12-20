import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  Compass,
  Eye,
  Globe,
  Layers,
  Save,
  Wrench,
} from 'lucide-react';
import { MaintenancePage } from '../pages/public/MaintenancePage';
import type { MaintenanceConfig } from '../types/lms';

export const MAINTAINABLE_PAGES: Array<{ id: string; label: string }> = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'subjects', label: 'Lessons & Library' },
  { id: 'assessments', label: 'Quizzes & Tests' },
  { id: 'timetable', label: 'Timetable' },
  { id: 'ai_center', label: 'AI Hub' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'calendar', label: 'Calendar' },
  { id: 'announcements', label: 'Announcements' },
  { id: 'chat', label: 'Messages' },
  { id: 'people', label: 'People & Groups' },
  { id: 'fees', label: 'Fees & Reminders' },
  { id: 'community', label: 'Lawley 2 Gallery' },
  { id: 'help', label: 'Help Centre' },
];

const DEFAULT_MAINTENANCE_MESSAGE =
  'This section is temporarily paused while we make a few quick improvements. Your lessons, marks, and records remain safe.';

interface MaintenanceAdminViewProps {
  config: MaintenanceConfig | null;
  onSaveConfig: (next: MaintenanceConfig) => Promise<void>;
  onPreview404Page?: () => void;
}

export function MaintenanceAdminView({
  config,
  onSaveConfig,
  onPreview404Page,
}: MaintenanceAdminViewProps) {
  const [enabled, setEnabled] = useState(Boolean(config?.enabled));
  const [scope, setScope] = useState<'all' | 'selected'>(() => {
    const pages = config?.targetPages;
    return pages && pages.length > 0 && !pages.includes('all') ? 'selected' : 'all';
  });
  const [selectedPages, setSelectedPages] = useState<string[]>(() => {
    const pages = config?.targetPages;
    return pages && pages.length > 0 && !pages.includes('all') ? pages : ['subjects'];
  });
  const [message, setMessage] = useState(config?.message || '');
  const [estimatedEnd, setEstimatedEnd] = useState(config?.estimatedEnd || '');

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  useEffect(() => {
    if (!config) return;
    setEnabled(Boolean(config.enabled));
    const pages = config.targetPages;
    if (pages && pages.length > 0 && !pages.includes('all')) {
      setScope('selected');
      setSelectedPages(pages);
    } else {
      setScope('all');
    }
    setMessage(config.message || '');
    setEstimatedEnd(config.estimatedEnd || '');
  }, [config]);

  const togglePage = (pageId: string) => {
    setSelectedPages((prev) =>
      prev.includes(pageId) ? prev.filter((id) => id !== pageId) : [...prev, pageId]
    );
  };

  const buildPayload = (nextEnabled: boolean): MaintenanceConfig => {
    const targetPages =
      scope === 'all' || selectedPages.length === 0 ? ['all'] : selectedPages;
    return {
      enabled: nextEnabled,
      title: config?.title?.trim() || 'Scheduled Maintenance',
      reason: scope === 'all' ? 'Portal Update' : 'Page Update',
      message: message.trim() || DEFAULT_MAINTENANCE_MESSAGE,
      estimatedEnd: estimatedEnd.trim(),
      contactEmail: config?.contactEmail || 'admin@ithuteng.co.za',
      contactPhone: config?.contactPhone || 'Lawley 2 Campus Office',
      allowAdminBypass: true,
      targetPages,
    };
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setError(null);
    if (enabled && scope === 'selected' && selectedPages.length === 0) {
      setError('Pick at least one page, or choose "All Pages".');
      return;
    }
    setSaving(true);
    try {
      await onSaveConfig(buildPayload(enabled));
      setNotice(
        enabled
          ? scope === 'all'
            ? 'Maintenance is now ON for the entire portal.'
            : `Maintenance is now ON for ${selectedPages.length} selected page${selectedPages.length === 1 ? '' : 's'}.`
          : 'Maintenance mode is OFF. All pages are open.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save maintenance settings.');
    } finally {
      setSaving(false);
    }
  };

  const selectedLabels = MAINTAINABLE_PAGES.filter((p) =>
    selectedPages.includes(p.id)
  ).map((p) => p.label);

  if (showPreview) {
    return (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-[#F6F8FC]">
        <MaintenancePage
          config={buildPayload(enabled)}
          affectedPageLabel={
            scope === 'selected' && selectedLabels.length > 0
              ? selectedLabels.join(', ')
              : undefined
          }
          previewMode
          onExitPreview={() => setShowPreview(false)}
        />
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => void handleSave(e)}
      className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
    >
      {/* Top Header + Simple Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="flex items-start gap-3">
          <div
            className={`p-2.5 rounded-xl shrink-0 transition-colors ${
              enabled ? 'bg-amber-50 text-amber-700' : 'bg-[#EBF2FC] text-[#2457A6]'
            }`}
          >
            <Wrench className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display font-semibold text-base text-[#26334A]">
              Maintenance Mode
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Pause the whole portal or just specific pages while making updates. Admins keep full access.
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Toggle maintenance mode"
          onClick={() => setEnabled((prev) => !prev)}
          className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
            enabled ? 'bg-amber-500' : 'bg-slate-200'
          }`}
        >
          <span
            className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-sm transition-transform ${
              enabled ? 'translate-x-7' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      {/* Feedback */}
      <AnimatePresence initial={false}>
        {notice && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-2.5 text-xs flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{notice}</span>
          </motion.div>
        )}
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-2.5 text-xs"
          >
            {error}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Scope Selection: All Pages vs Selected Pages */}
      <div className="space-y-3">
        <p className="text-xs font-semibold text-[#26334A]">Which pages should pause?</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`flex items-center gap-3 px-4 py-3 rounded-xl border text-left transition-all cursor-pointer ${
              scope === 'all'
                ? 'border-[#2457A6] bg-[#EBF2FC] text-[#2457A6]'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Globe className="w-4 h-4 shrink-0" />
            <div>
              <p className="text-xs font-semibold">All Pages</p>
              <p className="text-[11px] opacity-80">Pause the entire portal</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setScope('selected')}
            className={`flex items-center gap-3 px-4 py-3 rounded-xl border text-left transition-all cursor-pointer ${
              scope === 'selected'
                ? 'border-[#2457A6] bg-[#EBF2FC] text-[#2457A6]'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Layers className="w-4 h-4 shrink-0" />
            <div>
              <p className="text-xs font-semibold">Selected Pages Only</p>
              <p className="text-[11px] opacity-80">Choose one or more pages</p>
            </div>
          </button>
        </div>

        <AnimatePresence initial={false}>
          {scope === 'selected' && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="pt-1 flex flex-wrap gap-2">
                {MAINTAINABLE_PAGES.map((page) => {
                  const active = selectedPages.includes(page.id);
                  return (
                    <button
                      key={page.id}
                      type="button"
                      onClick={() => togglePage(page.id)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
                        active
                          ? 'bg-[#2457A6] border-[#2457A6] text-white'
                          : 'bg-[#F6F8FC] border-slate-200 text-slate-700 hover:border-[#2457A6]/50'
                      }`}
                    >
                      {page.label}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Just 2 simple optional inputs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Short message (optional)
          </label>
          <input
            type="text"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="We will be back shortly after a quick update."
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#2457A6]"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Expected return (optional)
          </label>
          <input
            type="datetime-local"
            value={estimatedEnd}
            onChange={(e) => setEstimatedEnd(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:outline-none focus:border-[#2457A6]"
          />
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPreview(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#26334A] hover:bg-slate-50 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5 text-[#2457A6]" />
            <span>Preview Page</span>
          </button>
          {onPreview404Page && (
            <button
              type="button"
              onClick={onPreview404Page}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#26334A] hover:bg-slate-50 cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5 text-[#25A89A]" />
              <span>Preview 404</span>
            </button>
          )}
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2457A6] text-white text-xs font-semibold hover:bg-[#1D4687] disabled:opacity-60 cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? 'Saving...' : 'Save Settings'}</span>
        </button>
      </div>
    </form>
  );
}
