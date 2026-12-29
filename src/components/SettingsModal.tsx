import { useState } from 'react';
import {
  Download,
  Eye,
  EyeOff,
  RotateCcw,
  X,
} from 'lucide-react';
import type { ExtensionSettings } from '../lib/types';

interface SettingsModalProps {
  settings: ExtensionSettings;
  onSaveSettings: (next: ExtensionSettings) => void;
  onExportBackup: () => void;
  onResetDefaults: () => void;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  onSaveSettings,
  onExportBackup,
  onResetDefaults,
  onClose,
}: SettingsModalProps) {
  const [draft, setDraft] = useState<ExtensionSettings>(() => ({
    jobsApiKey: settings.jobsApiKey ?? '',
    theme: settings.theme ?? 'light',
    sender: { ...settings.sender },
  }));
  const [showKey, setShowKey] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleSave = () => {
    onSaveSettings(draft);
    onClose();
  };

  return (
    <div className="flex h-full flex-col bg-[#f3f6fb]">
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
        <div>
          <h2 className="text-[14px] font-bold text-slate-900">Settings</h2>
          <p className="text-[11px] text-slate-500">
            Fresh Jobs feed key, sender signature &amp; backup
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close settings"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3 rs-scroll">
        {/* Fresh Jobs API (Optional) */}
        <form
          onSubmit={(e) => e.preventDefault()}
          className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2"
        >
          <h3 className="text-[12.5px] font-bold text-[#107c41]">
            Fresh Jobs Feed API (Optional)
          </h3>
          <p className="text-[11px] leading-snug text-slate-500">
            Leave blank to use free live public boards (<strong>Arbeitnow</strong> &amp; <strong>Jobicy</strong>). Add a <strong>RapidAPI JSearch</strong> key (or set <code>RAPIDAPI_KEY</code> on Vercel) to pull LinkedIn, Indeed &amp; Glassdoor jobs with strict 1h/12h/24h timestamp filtering.
          </p>
          <div className="relative">
            <input
              id="rs-jobs-api-key"
              name="jobsApiKey"
              autoComplete="off"
              aria-label="RapidAPI JSearch Key"
              type={showKey ? 'text' : 'password'}
              value={draft.jobsApiKey ?? ''}
              onChange={(e) => setDraft({ ...draft, jobsApiKey: e.target.value })}
              placeholder="Optional RapidAPI JSearch key..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-8 pl-2.5 text-[12px] outline-none focus:border-[#107c41] focus:bg-white"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              aria-label={showKey ? 'Hide API key' : 'Show API key'}
              className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
            >
              {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
          </div>
        </form>

        {/* Sender Profile */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2.5">
          <h3 className="text-[12.5px] font-bold text-[#1d5fd6]">
            Your Sender Info (for Templates)
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <input
              id="rs-sender-name"
              name="senderName"
              aria-label="Your name"
              type="text"
              value={draft.sender.name}
              onChange={(e) =>
                setDraft({ ...draft, sender: { ...draft.sender, name: e.target.value } })
              }
              placeholder="Your Name"
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[12px] outline-none focus:border-[#1d5fd6]"
            />
            <input
              id="rs-sender-title"
              name="senderTitle"
              aria-label="Your title"
              type="text"
              value={draft.sender.title}
              onChange={(e) =>
                setDraft({ ...draft, sender: { ...draft.sender, title: e.target.value } })
              }
              placeholder="Your Title"
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[12px] outline-none focus:border-[#1d5fd6]"
            />
          </div>
          <input
            id="rs-sender-company"
            name="senderCompany"
            aria-label="Your company or agency"
            type="text"
            value={draft.sender.company}
            onChange={(e) =>
              setDraft({ ...draft, sender: { ...draft.sender, company: e.target.value } })
            }
            placeholder="Your Company / Agency"
            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-[12px] outline-none focus:border-[#1d5fd6]"
          />
          <input
            id="rs-sender-contact"
            name="senderContact"
            aria-label="Your email or phone signature"
            type="text"
            value={draft.sender.contact}
            onChange={(e) =>
              setDraft({ ...draft, sender: { ...draft.sender, contact: e.target.value } })
            }
            placeholder="Email / Phone signature (for {{senderContact}})"
            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-[12px] outline-none focus:border-[#1d5fd6]"
          />
        </div>

        {/* Data & Backup */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2">
          <h3 className="text-[12.5px] font-bold text-[#1d5fd6]">Data &amp; Backup</h3>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onExportBackup}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 py-1.5 text-[11.5px] font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export JSON</span>
            </button>
            {confirmReset ? (
              <button
                type="button"
                onClick={() => {
                  onResetDefaults();
                  setConfirmReset(false);
                }}
                className="rounded-lg bg-rose-600 py-1.5 text-[11.5px] font-semibold text-white hover:bg-rose-700"
              >
                Confirm Reset
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 py-1.5 text-[11.5px] font-semibold text-slate-700 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Defaults</span>
              </button>
            )}
          </div>
          <p className="text-[10.5px] text-slate-400">
            Backup excludes API keys. Reset restores default job categories &amp; templates.
          </p>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-white px-4 py-2.5">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-[12px] font-semibold text-slate-600 hover:bg-slate-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleSave}
          className="rounded-lg bg-[#1d5fd6] px-4 py-1.5 text-[12px] font-semibold text-white hover:bg-[#174db0]"
        >
          Save Settings
        </button>
      </div>
    </div>
  );
}
