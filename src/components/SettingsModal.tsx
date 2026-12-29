import { useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Loader2,
  RotateCcw,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { EnrichmentProvider, ExtensionSettings } from '../lib/types';

interface SettingsModalProps {
  settings: ExtensionSettings;
  isWebApp?: boolean;
  onSaveSettings: (next: ExtensionSettings) => void;
  onTestKey: (
    provider: Exclude<EnrichmentProvider, 'demo'>,
    apiKey: string,
  ) => Promise<string>;
  onExportBackup: () => void;
  onResetDefaults: () => void;
  onClose: () => void;
}

const PROVIDERS: Array<{
  id: EnrichmentProvider;
  name: string;
  desc: string;
}> = [
  {
    id: 'demo',
    name: 'Demo Mode (Built-in)',
    desc: 'Synthetic sample contacts (.example emails & 555 phones). Zero API keys or credits.',
  },
  {
    id: 'hunter',
    name: 'Hunter.io',
    desc: 'Email Finder API v2 via X-API-KEY header (uses domain or LinkedIn handle).',
  },
  {
    id: 'apollo',
    name: 'Apollo.io',
    desc: 'People Match API v1 via x-api-key header (supports LinkedIn URL match).',
  },
  {
    id: 'pdl',
    name: 'People Data Labs',
    desc: 'Person Enrichment API v5 via X-Api-Key header.',
  },
];

export function SettingsModal({
  settings,
  isWebApp = false,
  onSaveSettings,
  onTestKey,
  onExportBackup,
  onResetDefaults,
  onClose,
}: SettingsModalProps) {
  const [draft, setDraft] = useState<ExtensionSettings>(() => ({
    ...settings,
    apiKeys: { ...settings.apiKeys },
    sender: { ...settings.sender },
  }));
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const activeProvider = draft.provider;
  const activeKey =
    activeProvider === 'demo' ? '' : draft.apiKeys[activeProvider];

  const handleTest = async () => {
    if (activeProvider === 'demo') return;
    setTesting(true);
    setTestResult(null);
    try {
      const message = await onTestKey(activeProvider, activeKey);
      setTestResult({ ok: true, message });
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Test failed.',
      });
    } finally {
      setTesting(false);
    }
  };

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
            Contact enrichment provider &amp; sender info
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
        {/* Provider Selector */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2.5">
          <h3 className="text-[12.5px] font-bold text-[#1d5fd6]">
            Contact Lookup Provider
          </h3>

          <div className="space-y-1.5">
            {PROVIDERS.map((p) => {
              const selected = draft.provider === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setDraft({ ...draft, provider: p.id });
                    setTestResult(null);
                  }}
                  className={`flex w-full items-start gap-2.5 rounded-lg border p-2.5 text-left transition ${
                    selected
                      ? 'border-[#1d5fd6] bg-blue-50/60'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      selected
                        ? 'border-[#1d5fd6] bg-[#1d5fd6]'
                        : 'border-slate-300'
                    }`}
                  >
                    {selected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-semibold text-slate-800">
                      {p.name}
                    </p>
                    <p className="text-[11px] leading-snug text-slate-500">
                      {p.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* API Key Input */}
          {activeProvider !== 'demo' && (
            <form
              onSubmit={(e) => e.preventDefault()}
              className="mt-2 space-y-2 border-t border-slate-100 pt-2.5"
            >
              <label
                htmlFor="rs-api-key"
                className="block text-[11.5px] font-semibold text-slate-700"
              >
                {PROVIDERS.find((p) => p.id === activeProvider)?.name} API Key
              </label>
              <div className="flex gap-1.5">
                <div className="relative flex-1">
                  <input
                    id="rs-api-key"
                    name="apiKey"
                    autoComplete="off"
                    type={showKey ? 'text' : 'password'}
                    value={activeKey}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        apiKeys: {
                          ...draft.apiKeys,
                          [activeProvider]: e.target.value,
                        },
                      })
                    }
                    placeholder="Paste your API key..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-8 pl-2.5 text-[12px] outline-none focus:border-[#1d5fd6] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    aria-label={showKey ? 'Hide API key' : 'Show API key'}
                    className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    {showKey ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleTest}
                  disabled={testing || !activeKey.trim()}
                  className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  {testing && <Loader2 className="h-3 w-3 animate-spin" />}
                  <span>Test</span>
                </button>
              </div>

              {activeProvider === 'apollo' && (
                <label className="flex cursor-pointer items-center gap-2 text-[11px] text-slate-600">
                  <input
                    id="rs-reveal-personal"
                    name="revealPersonalEmails"
                    type="checkbox"
                    checked={draft.revealPersonalEmails}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        revealPersonalEmails: e.target.checked,
                      })
                    }
                    className="h-3.5 w-3.5 rounded accent-[#1d5fd6]"
                  />
                  <span>Request personal emails (may use extra Apollo credits)</span>
                </label>
              )}

              {testResult && (
                <div
                  className={`flex items-start gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                    testResult.ok
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-rose-200 bg-rose-50 text-rose-700'
                  }`}
                >
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{testResult.message}</span>
                </div>
              )}

              <div className="flex items-start gap-1.5 rounded-lg border border-amber-200/80 bg-amber-50 px-2.5 py-2 text-[10.5px] leading-snug text-amber-900">
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                <span>
                  {isWebApp ? (
                    <>
                      Keys stay in your browser (<code>localStorage</code>) and pass over HTTPS through <code>/api/enrich</code> (never logged or stored on the server). Leave blank if you set <code>HUNTER_API_KEY</code> / <code>APOLLO_API_KEY</code> / <code>PDL_API_KEY</code> on Vercel.
                    </>
                  ) : (
                    <>
                      Keys are stored locally in your browser (<code>chrome.storage.local</code>) and sent directly from the extension worker to the provider. Use a backend proxy if sharing with a team.
                    </>
                  )}
                </span>
              </div>
            </form>
          )}
        </div>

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
          <input
            id="rs-jobs-api-key"
            name="jobsApiKey"
            autoComplete="off"
            aria-label="RapidAPI JSearch Key"
            type={showKey ? 'text' : 'password'}
            value={draft.jobsApiKey ?? ''}
            onChange={(e) => setDraft({ ...draft, jobsApiKey: e.target.value })}
            placeholder="Optional RapidAPI JSearch key..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[12px] outline-none focus:border-[#107c41] focus:bg-white"
          />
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
            Backup excludes API keys. Reset restores default job categories &amp; templates only (keeps saved contacts).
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
