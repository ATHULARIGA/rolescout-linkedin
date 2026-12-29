import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  List,
  Loader2,
  Mail,
  MessageSquarePlus,
  Phone,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import { contactsToCsv, downloadTextFile } from '../lib/csv';
import {
  buildLinkedInPeopleSearchUrl,
  buildManualProfile,
  openUrlInNewTab,
  parseBulkProfileLines,
  suggestNameFromLinkedInUrl,
} from '../lib/linkedin';
import type {
  ContactStatus,
  DetectedProfile,
  EnrichmentProvider,
  EnrichmentResult,
  PageDetectionResponse,
  SavedContact,
} from '../lib/types';

interface ContactsTabProps {
  detection: PageDetectionResponse | null;
  detecting: boolean;
  demoModePreview: boolean;
  isWebApp?: boolean;
  provider: EnrichmentProvider;
  revealedCache: Record<string, EnrichmentResult>;
  savedContacts: SavedContact[];
  onRefreshDetection: () => void;
  onStartDemoPreview: () => void;
  onExitDemoPreview: () => void;
  onAddManualProfiles: (profiles: DetectedProfile[]) => void;
  onRevealProfile: (profile: DetectedProfile, domainOverride?: string) => Promise<void>;
  onSaveContact: (profile: DetectedProfile) => void;
  onRemoveSaved: (id: string) => void;
  onUpdateSaved: (id: string, patch: Partial<Pick<SavedContact, 'status' | 'notes'>>) => void;
  onClearAllSaved: () => void;
  onUseInTemplate: (profile: DetectedProfile) => void;
  onOpenSettings: () => void;
  onScrollTop: () => void;
  onNotify: (msg: string) => void;
}

const STATUS_BADGE: Record<ContactStatus, string> = {
  new: 'bg-blue-50 text-blue-700 border-blue-200',
  contacted: 'bg-amber-50 text-amber-700 border-amber-200',
  replied: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  archived: 'bg-slate-100 text-slate-500 border-slate-200',
};

const AVATAR_TONES = [
  'bg-blue-100 text-blue-700',
  'bg-emerald-100 text-emerald-700',
  'bg-indigo-100 text-indigo-700',
  'bg-amber-100 text-amber-700',
  'bg-rose-100 text-rose-700',
];

function avatarTone(key: string): string {
  let sum = 0;
  for (let i = 0; i < key.length; i++) sum += key.charCodeAt(i);
  return AVATAR_TONES[sum % AVATAR_TONES.length];
}

function providerLabel(provider: EnrichmentProvider): string {
  if (provider === 'demo') return 'Demo';
  if (provider === 'hunter') return 'Hunter.io';
  if (provider === 'apollo') return 'Apollo.io';
  return 'PDL';
}

export function ContactsTab({
  detection,
  detecting,
  demoModePreview,
  isWebApp = false,
  provider,
  revealedCache,
  savedContacts,
  onRefreshDetection,
  onStartDemoPreview,
  onExitDemoPreview,
  onAddManualProfiles,
  onRevealProfile,
  onSaveContact,
  onRemoveSaved,
  onUpdateSaved,
  onClearAllSaved,
  onUseInTemplate,
  onOpenSettings,
  onScrollTop,
  onNotify,
}: ContactsTabProps) {
  const [subView, setSubView] = useState<'page' | 'saved'>('page');
  const [guideOpen, setGuideOpen] = useState<'search' | 'profile' | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [loadingIds, setLoadingIds] = useState<Set<string>>(new Set());
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [domainOverrides, setDomainOverrides] = useState<Record<string, string>>({});
  const [bulkRevealing, setBulkRevealing] = useState(false);

  const [manualUrl, setManualUrl] = useState('');
  const [manualName, setManualName] = useState('');
  const [isNameAutoFilled, setIsNameAutoFilled] = useState(true);
  const [manualCompany, setManualCompany] = useState('');
  const [manualDomain, setManualDomain] = useState('');
  const [manualTitle, setManualTitle] = useState('');
  const [manualLocation, setManualLocation] = useState('');
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkText, setBulkText] = useState('');

  const [savedSearch, setSavedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ContactStatus>('all');
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const handleManualUrlChange = (val: string) => {
    setManualUrl(val);
    if (isNameAutoFilled || !manualName.trim()) {
      const guessed = suggestNameFromLinkedInUrl(val);
      setManualName(guessed);
      setIsNameAutoFilled(true);
    }
  };

  const handleManualNameChange = (val: string) => {
    setManualName(val);
    setIsNameAutoFilled(val.trim().length === 0);
  };

  const resetManualForm = () => {
    setManualUrl('');
    setManualName('');
    setIsNameAutoFilled(true);
    setManualCompany('');
    setManualDomain('');
    setManualTitle('');
    setManualLocation('');
  };

  const handleManualSubmit = async (alsoReveal: boolean) => {
    const profile = buildManualProfile({
      linkedinUrl: manualUrl,
      fullName: manualName,
      company: manualCompany,
      companyDomain: manualDomain,
      title: manualTitle,
      location: manualLocation,
    });
    if (!profile) {
      onNotify('Enter a LinkedIn profile URL or full name.');
      return;
    }
    onAddManualProfiles([profile]);
    resetManualForm();
    if (alsoReveal) {
      await handleRevealOne(profile);
    } else {
      onNotify(`Added ${profile.fullName} to lookup queue`);
    }
  };

  const handleBulkImport = () => {
    const parsed = parseBulkProfileLines(bulkText);
    if (!parsed.length) {
      onNotify('Paste one candidate per line (e.g. Jane Doe, Stripe, https://linkedin.com/in/jane-doe).');
      return;
    }
    onAddManualProfiles(parsed);
    setBulkText('');
    setShowBulkPaste(false);
    onNotify(`Added ${parsed.length} profile${parsed.length === 1 ? '' : 's'} to queue`);
  };

  const savedIdSet = useMemo(
    () => new Set(savedContacts.map((c) => c.id)),
    [savedContacts],
  );

  const profiles = detection?.profiles ?? [];

  const filteredSaved = useMemo(() => {
    const q = savedSearch.trim().toLowerCase();
    return savedContacts.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      const emailText = c.enrichment?.emails.map((e) => e.address).join(' ') ?? '';
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.company.toLowerCase().includes(q) ||
        emailText.toLowerCase().includes(q)
      );
    });
  }, [savedContacts, savedSearch, statusFilter]);

  const handleRevealOne = async (profile: DetectedProfile) => {
    setRowErrors((prev) => {
      const next = { ...prev };
      delete next[profile.id];
      return next;
    });
    setLoadingIds((prev) => new Set(prev).add(profile.id));
    try {
      await onRevealProfile(profile, domainOverrides[profile.id]);
    } catch (err) {
      setRowErrors((prev) => ({
        ...prev,
        [profile.id]: err instanceof Error ? err.message : 'Reveal failed.',
      }));
    } finally {
      setLoadingIds((prev) => {
        const next = new Set(prev);
        next.delete(profile.id);
        return next;
      });
    }
  };

  const handleBulkReveal = async () => {
    const targets = profiles.filter(
      (p) => selectedIds.has(p.id) && !revealedCache[p.id],
    );
    if (targets.length === 0) {
      onNotify('Select unrevealed profiles first.');
      return;
    }
    setBulkRevealing(true);
    for (let i = 0; i < targets.length; i++) {
      await handleRevealOne(targets[i]);
      if (provider !== 'demo' && i < targets.length - 1) {
        await new Promise((r) => setTimeout(r, 250));
      }
    }
    setBulkRevealing(false);
  };

  const handleBulkSave = () => {
    const targets = profiles.filter((p) => selectedIds.has(p.id));
    targets.forEach((p) => {
      if (!savedIdSet.has(p.id)) onSaveContact(p);
    });
    onNotify(`Saved ${targets.length} contact${targets.length === 1 ? '' : 's'} to list`);
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === profiles.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(profiles.map((p) => p.id)));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const copyValue = async (val: string, label: string) => {
    try {
      await navigator.clipboard.writeText(val);
      onNotify(`Copied ${label}`);
    } catch {
      onNotify('Clipboard access blocked.');
    }
  };

  const handleExportCsv = () => {
    if (!savedContacts.length) return;
    const csv = contactsToCsv(filteredSaved.length ? filteredSaved : savedContacts);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(`rolescout-contacts-${stamp}.csv`, csv, 'text/csv;charset=utf-8;');
    onNotify(`Exported ${(filteredSaved.length ? filteredSaved : savedContacts).length} contacts to CSV`);
  };

  const handleCopyAllEmails = async () => {
    const all = Array.from(
      new Set(
        filteredSaved
          .flatMap((c) => c.enrichment?.emails.map((e) => e.address) ?? [])
          .filter(Boolean),
      ),
    );
    if (!all.length) {
      onNotify('No revealed emails in the current list yet.');
      return;
    }
    await copyValue(all.join(', '), `${all.length} email${all.length === 1 ? '' : 's'}`);
  };

  return (
    <div className={isWebApp ? 'space-y-4 p-4 md:p-5' : 'space-y-3 p-3'}>
      {/* Sub-view segmented pill */}
      <div className="flex items-center justify-between gap-2">
        <div
          className={`grid grid-cols-2 rounded-lg border border-slate-200 bg-slate-100 p-0.5 ${
            isWebApp ? 'w-full max-w-xs' : 'flex-1'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              setSubView('page');
              onScrollTop();
            }}
            className={`rounded-md py-1.5 text-[12px] font-semibold transition ${
              subView === 'page'
                ? 'bg-white text-[#1d5fd6] shadow-sm'
                : 'text-slate-600 hover:text-slate-800'
            }`}
          >
            {isWebApp ? 'Lookup' : 'Current Page'}
          </button>
          <button
            type="button"
            onClick={() => {
              setSubView('saved');
              onScrollTop();
            }}
            className={`rounded-md py-1.5 text-[12px] font-semibold transition ${
              subView === 'saved'
                ? 'bg-white text-[#1d5fd6] shadow-sm'
                : 'text-slate-600 hover:text-slate-800'
            }`}
          >
            Saved ({savedContacts.length})
          </button>
        </div>
        {!isWebApp && (
          <button
            type="button"
            onClick={onRefreshDetection}
            disabled={detecting}
            title="Re-scan current page"
            aria-label="Re-scan current page"
            className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-[#1d5fd6] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${detecting ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>

      {/* SAVED CONTACTS VIEW */}
      {subView === 'saved' && (
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[13px] font-bold text-slate-800">
              Saved Contacts ({savedContacts.length})
            </h3>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopyAllEmails}
                disabled={!savedContacts.length}
                className="flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
              >
                <Copy className="h-3 w-3" />
                <span>Emails</span>
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={!savedContacts.length}
                className="flex items-center gap-1 rounded-md bg-[#107c41] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0c6233] disabled:opacity-40"
              >
                <Download className="h-3 w-3" />
                <span>CSV</span>
              </button>
            </div>
          </div>

          {savedContacts.length > 0 && (
            <div className="flex gap-1.5">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  id="rs-saved-search"
                  name="savedSearch"
                  aria-label="Search saved contacts"
                  type="text"
                  value={savedSearch}
                  onChange={(e) => setSavedSearch(e.target.value)}
                  placeholder="Search saved contacts..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-2.5 pl-7 text-[11.5px] outline-none focus:border-[#1d5fd6] focus:bg-white"
                />
              </div>
              <select
                id="rs-saved-status-filter"
                name="statusFilter"
                aria-label="Filter saved contacts by status"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'all' | ContactStatus)
                }
                className="rs-select rounded-lg border border-slate-200 bg-white py-1.5 pl-2 text-[11.5px] text-slate-700 outline-none focus:border-[#1d5fd6]"
              >
                <option value="all">All</option>
                <option value="new">New</option>
                <option value="contacted">Contacted</option>
                <option value="replied">Replied</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          )}

          {filteredSaved.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-8 text-center text-[12px] text-slate-500">
              {savedContacts.length === 0
                ? 'No saved contacts yet. Reveal or save profiles from LinkedIn (or try Demo Preview) to build your outreach list.'
                : 'No contacts match your filter.'}
            </div>
          ) : (
            <div className={isWebApp ? 'grid items-start gap-2.5 md:grid-cols-2' : 'space-y-2'}>
              {filteredSaved.map((c) => (
                <div
                  key={c.id}
                  className="rounded-lg border border-slate-200 bg-slate-50/60 p-2.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${avatarTone(c.id)}`}
                      >
                        {c.avatarInitials}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-[12.5px] font-bold text-slate-800">
                          {c.fullName}
                        </p>
                        {c.title && (
                          <p className="truncate text-[11px] text-slate-500">
                            {c.title}
                          </p>
                        )}
                        {(c.company || c.location) && (
                          <p className="truncate text-[10.5px] font-medium text-slate-400">
                            {[c.company, c.location].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>
                    <select
                      id={`rs-status-${c.id}`}
                      name={`status-${c.id}`}
                      aria-label={`Status for ${c.fullName}`}
                      value={c.status}
                      onChange={(e) =>
                        onUpdateSaved(c.id, {
                          status: e.target.value as ContactStatus,
                        })
                      }
                      className={`rs-select shrink-0 rounded-full border py-0.5 pl-2 text-[10px] font-semibold outline-none ${STATUS_BADGE[c.status]}`}
                    >
                      <option value="new">New</option>
                      <option value="contacted">Contacted</option>
                      <option value="replied">Replied</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>

                  {c.enrichment?.emails.map((email) => (
                    <div
                      key={email.address}
                      className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px]"
                    >
                      <span className="flex min-w-0 items-center gap-1.5 truncate text-slate-700">
                        <Mail className="h-3 w-3 shrink-0 text-[#1d5fd6]" />
                        <span className="truncate">{email.address}</span>
                        {email.status === 'demo' && (
                          <span className="rounded bg-amber-100 px-1 py-0.5 text-[9px] font-bold text-amber-800">
                            DEMO
                          </span>
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyValue(email.address, 'email')}
                        aria-label={`Copy email ${email.address}`}
                        className="shrink-0 text-slate-400 hover:text-[#1d5fd6]"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                    </div>
                  ))}

                  {c.enrichment?.phones.map((phone) => (
                    <div
                      key={phone}
                      className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px]"
                    >
                      <span className="flex items-center gap-1.5 text-slate-700">
                        <Phone className="h-3 w-3 text-emerald-600" />
                        <span>{phone}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => copyValue(phone, 'phone')}
                        aria-label={`Copy phone ${phone}`}
                        className="text-slate-400 hover:text-[#1d5fd6]"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                    </div>
                  ))}

                  <input
                    id={`rs-notes-${c.id}`}
                    name={`notes-${c.id}`}
                    aria-label={`Notes for ${c.fullName}`}
                    type="text"
                    value={c.notes}
                    onChange={(e) => onUpdateSaved(c.id, { notes: e.target.value })}
                    placeholder="Add note (e.g. open to C2C, spoke Tuesday)..."
                    className="w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700 placeholder:text-slate-400 outline-none focus:border-[#1d5fd6]"
                  />

                  <div className="flex items-center justify-between pt-0.5">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onUseInTemplate(c)}
                        className="flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10.5px] font-semibold text-slate-700 hover:border-[#1d5fd6] hover:text-[#1d5fd6]"
                      >
                        <MessageSquarePlus className="h-3 w-3" />
                        <span>Template</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openUrlInNewTab(c.linkedinUrl)}
                        className="flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10.5px] font-semibold text-slate-600 hover:text-[#1d5fd6]"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Profile</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveSaved(c.id)}
                      title="Delete contact"
                      aria-label={`Delete contact ${c.fullName}`}
                      className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {savedContacts.length > 0 && (
            <div className="flex items-center justify-end border-t border-slate-100 pt-2">
              {confirmClearAll ? (
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="text-rose-600 font-semibold">Clear all saved?</span>
                  <button
                    type="button"
                    onClick={() => {
                      onClearAllSaved();
                      setConfirmClearAll(false);
                    }}
                    className="rounded bg-rose-600 px-2 py-0.5 font-semibold text-white hover:bg-rose-700"
                  >
                    Yes, clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="rounded border border-slate-200 px-2 py-0.5 text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="text-[11px] font-medium text-slate-400 hover:text-rose-600"
                >
                  Clear all saved contacts
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* CURRENT PAGE / LOOKUP VIEW */}
      {subView === 'page' && (
        <>
          {/* Web-app Manual Contact Lookup Form (no extension required!) */}
          {isWebApp && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[14px] font-bold text-slate-900">
                    Contact Lookup
                  </h2>
                  <p className="text-[11.5px] text-slate-500">
                    Paste a LinkedIn URL or name + company — no browser extension needed. Provider:{' '}
                    <strong>{providerLabel(provider)}</strong>
                    {provider === 'demo' && ' (synthetic test data)'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowBulkPaste((v) => !v)}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    {showBulkPaste ? 'Hide Bulk Paste' : 'Bulk Paste'}
                  </button>
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1d5fd6] hover:bg-blue-50"
                  >
                    Configure API
                  </button>
                </div>
              </div>

              {showBulkPaste ? (
                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <label
                    htmlFor="rs-bulk-paste"
                    className="block text-[11.5px] font-semibold text-slate-700"
                  >
                    One candidate per line (comma, tab, or pipe separated)
                  </label>
                  <textarea
                    id="rs-bulk-paste"
                    name="bulkPaste"
                    rows={4}
                    value={bulkText}
                    onChange={(e) => setBulkText(e.target.value)}
                    placeholder={`Jane Doe, Stripe, https://www.linkedin.com/in/jane-doe\nAlex Rivera, Datadog, Staff SRE`}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[12px] outline-none focus:border-[#1d5fd6]"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowBulkPaste(false)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11.5px] font-semibold text-slate-600 hover:bg-slate-100"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleBulkImport}
                      className="rounded-lg bg-[#1d5fd6] px-3.5 py-1.5 text-[11.5px] font-semibold text-white hover:bg-[#174db0]"
                    >
                      Import Candidates
                    </button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleManualSubmit(true);
                  }}
                  className="space-y-2.5"
                >
                  <div className="grid gap-2 md:grid-cols-2">
                    <div>
                      <label
                        htmlFor="rs-manual-url"
                        className="mb-1 block text-[11px] font-semibold text-slate-600"
                      >
                        LinkedIn Profile URL
                      </label>
                      <input
                        id="rs-manual-url"
                        name="manualUrl"
                        type="text"
                        value={manualUrl}
                        onChange={(e) => handleManualUrlChange(e.target.value)}
                        placeholder="https://www.linkedin.com/in/..."
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[12px] outline-none focus:border-[#1d5fd6] focus:bg-white"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="rs-manual-name"
                        className="mb-1 block text-[11px] font-semibold text-slate-600"
                      >
                        Full Name
                      </label>
                      <input
                        id="rs-manual-name"
                        name="manualName"
                        type="text"
                        value={manualName}
                        onChange={(e) => handleManualNameChange(e.target.value)}
                        placeholder="e.g. Priya Sharma"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[12px] outline-none focus:border-[#1d5fd6] focus:bg-white"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="rs-manual-company"
                        className="mb-1 block text-[11px] font-semibold text-slate-600"
                      >
                        Company
                      </label>
                      <input
                        id="rs-manual-company"
                        name="manualCompany"
                        type="text"
                        value={manualCompany}
                        onChange={(e) => setManualCompany(e.target.value)}
                        placeholder="e.g. Stripe"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[12px] outline-none focus:border-[#1d5fd6] focus:bg-white"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="rs-manual-domain"
                        className="mb-1 block text-[11px] font-semibold text-slate-600"
                      >
                        Company Domain (optional)
                      </label>
                      <input
                        id="rs-manual-domain"
                        name="manualDomain"
                        type="text"
                        value={manualDomain}
                        onChange={(e) => setManualDomain(e.target.value)}
                        placeholder="e.g. stripe.com"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[12px] outline-none focus:border-[#1d5fd6] focus:bg-white"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="rs-manual-title"
                        className="mb-1 block text-[11px] font-semibold text-slate-600"
                      >
                        Title / Role (optional)
                      </label>
                      <input
                        id="rs-manual-title"
                        name="manualTitle"
                        type="text"
                        value={manualTitle}
                        onChange={(e) => setManualTitle(e.target.value)}
                        placeholder="e.g. Staff Java Developer"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[12px] outline-none focus:border-[#1d5fd6] focus:bg-white"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="rs-manual-location"
                        className="mb-1 block text-[11px] font-semibold text-slate-600"
                      >
                        Location (optional)
                      </label>
                      <input
                        id="rs-manual-location"
                        name="manualLocation"
                        type="text"
                        value={manualLocation}
                        onChange={(e) => setManualLocation(e.target.value)}
                        placeholder="e.g. Austin, TX"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[12px] outline-none focus:border-[#1d5fd6] focus:bg-white"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onStartDemoPreview();
                          onScrollTop();
                        }}
                        className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[12px] font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                        <span>Load Demo Profiles</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openUrlInNewTab(buildLinkedInPeopleSearchUrl('Java Developer'))
                        }
                        className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>LinkedIn People</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleManualSubmit(false)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Add to Queue
                      </button>
                      <button
                        type="submit"
                        className="rounded-lg bg-[#1d5fd6] px-4 py-1.5 text-[12px] font-semibold text-white hover:bg-[#174db0]"
                      >
                        Reveal Contact
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* Demo preview banner */}
          {demoModePreview && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11.5px] text-amber-900">
              <span className="flex items-center gap-1.5 font-medium">
                <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                Demo Preview (sample profiles)
              </span>
              <button
                type="button"
                onClick={onExitDemoPreview}
                className="font-semibold text-amber-800 underline hover:text-amber-950"
              >
                Exit
              </button>
            </div>
          )}

          {/* UNSUPPORTED PAGE — SignalHire-style guided empty state (extension only) */}
          {!isWebApp && (!detection || detection.pageKind === 'unsupported' || profiles.length === 0) && (
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
              <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#1d5fd6]">
                <Search className="h-5 w-5" />
              </div>
              <h2 className="text-center text-[14.5px] font-bold leading-snug text-slate-900">
                RoleScout doesn&apos;t detect profiles on this page
              </h2>
              <p className="mt-1 text-center text-[11.5px] leading-relaxed text-slate-500">
                {detection?.message ||
                  "Visit a LinkedIn Search Results page or a Person's Profile page to detect visible profiles and look up contact details."}
              </p>

              {/* Expandable guide card 1: Search Results page */}
              <div className="mt-3 space-y-2">
                <div
                  className={`overflow-hidden rounded-xl border transition ${
                    guideOpen === 'search'
                      ? 'border-[#1d5fd6]/40 bg-blue-50/20'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setGuideOpen((prev) => (prev === 'search' ? null : 'search'))
                    }
                    className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-[#1d5fd6]">
                      <List className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-bold text-slate-800">
                        Search Results page
                      </p>
                      <p className="text-[11.5px] text-slate-500">
                        Find contacts for multiple profiles
                      </p>
                    </div>
                    {guideOpen === 'search' ? (
                      <ChevronDown className="h-4 w-4 text-slate-500" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-slate-500" />
                    )}
                  </button>

                  {guideOpen === 'search' && (
                    <div className="px-3 pb-3">
                      <div className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-2">
                        {[
                          { initials: 'PS', name: 'Priya Sharma', role: 'Java Developer', tone: 'bg-blue-100 text-blue-700' },
                          { initials: 'MC', name: 'Marcus Chen', role: 'Cloud Architect', tone: 'bg-emerald-100 text-emerald-700' },
                          { initials: 'ER', name: 'Elena Rostova', role: 'Data Recruiter', tone: 'bg-indigo-100 text-indigo-700' },
                        ].map((row) => (
                          <div
                            key={row.name}
                            className="flex items-center justify-between gap-2"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <div
                                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${row.tone}`}
                              >
                                {row.initials}
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-[11px] font-semibold text-slate-800">
                                  {row.name}
                                </p>
                                <p className="truncate text-[9.5px] text-slate-400">
                                  {row.role}
                                </p>
                              </div>
                            </div>
                            <span className="shrink-0 rounded-md bg-[#4d7fd3] px-2.5 py-1 text-[10px] font-semibold text-white">
                              Reveal Contacts
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Expandable guide card 2: Profile page */}
                <div
                  className={`overflow-hidden rounded-xl border transition ${
                    guideOpen === 'profile'
                      ? 'border-[#1d5fd6]/40 bg-blue-50/20'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setGuideOpen((prev) => (prev === 'profile' ? null : 'profile'))
                    }
                    className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                      <User className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-bold text-slate-800">
                        Profile page
                      </p>
                      <p className="text-[11.5px] text-slate-500">
                        Find a single person&apos;s contact details
                      </p>
                    </div>
                    {guideOpen === 'profile' ? (
                      <ChevronDown className="h-4 w-4 text-slate-500" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-slate-500" />
                    )}
                  </button>
                  {guideOpen === 'profile' && (
                    <div className="px-3 pb-3">
                      <p className="rounded-lg border border-slate-200 bg-white p-2.5 text-[11.5px] leading-relaxed text-slate-600">
                        Open any <code className="rounded bg-slate-100 px-1 text-[11px]">linkedin.com/in/...</code> page. RoleScout detects the name, headline, company, and location so you can reveal emails via <strong>{providerLabel(provider)}</strong>, save to CSV, or auto-fill outreach templates.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Action buttons */}
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onStartDemoPreview();
                    onScrollTop();
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-lg bg-[#1d5fd6] px-3 py-2 text-[12px] font-semibold text-white transition hover:bg-[#174db0]"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Try Demo Preview</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    openUrlInNewTab(buildLinkedInPeopleSearchUrl('Java Developer'))
                  }
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[12px] font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>LinkedIn People</span>
                </button>
              </div>
              <button
                type="button"
                onClick={onOpenSettings}
                className="mt-2.5 block w-full text-center text-[11.5px] font-semibold text-[#1d5fd6] hover:underline"
              >
                Configure enrichment API key ({providerLabel(provider)}) &rsaquo;
              </button>
            </div>
          )}

          {/* PROFILE / SEARCH RESULTS DETECTED */}
          {detection &&
            (detection.pageKind === 'profile' || detection.pageKind === 'search') &&
            profiles.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm space-y-2.5">
                {/* Header + bulk actions for search results */}
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-[13px] font-bold text-slate-800">
                      {detection.pageKind === 'profile'
                        ? 'Profile Detected'
                        : `Search Results (${profiles.length})`}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Source: <strong>{providerLabel(provider)}</strong>
                      {provider === 'demo' && ' · synthetic test data'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="rounded-md border border-slate-200 px-2 py-1 text-[10.5px] font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Switch API
                  </button>
                </div>

                {detection.pageKind === 'search' && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                    <label className="flex cursor-pointer items-center gap-1.5 text-[11.5px] font-semibold text-slate-700">
                      <input
                        id="rs-select-all-profiles"
                        name="selectAllProfiles"
                        type="checkbox"
                        checked={
                          profiles.length > 0 && selectedIds.size === profiles.length
                        }
                        onChange={toggleSelectAll}
                        className="h-3.5 w-3.5 rounded accent-[#1d5fd6]"
                      />
                      <span>Select all ({selectedIds.size})</span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleBulkSave}
                        disabled={!selectedIds.size}
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={handleBulkReveal}
                        disabled={!selectedIds.size || bulkRevealing}
                        className="flex items-center gap-1 rounded-md bg-[#1d5fd6] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#174db0] disabled:opacity-40"
                      >
                        {bulkRevealing && <Loader2 className="h-3 w-3 animate-spin" />}
                        <span>Reveal Selected</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Profile Cards */}
                <div className={isWebApp ? 'grid items-start gap-2.5 md:grid-cols-2' : 'space-y-2'}>
                  {profiles.map((profile) => {
                    const enriched = revealedCache[profile.id];
                    const isLoading = loadingIds.has(profile.id);
                    const isSaved = savedIdSet.has(profile.id);
                    const error = rowErrors[profile.id];

                    return (
                      <div
                        key={profile.id}
                        className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-2 transition hover:border-slate-300"
                      >
                        <div className="flex items-start gap-2">
                          {detection.pageKind === 'search' && (
                            <input
                              id={`rs-select-${profile.id}`}
                              name={`select-${profile.id}`}
                              aria-label={`Select ${profile.fullName}`}
                              type="checkbox"
                              checked={selectedIds.has(profile.id)}
                              onChange={() => toggleSelectOne(profile.id)}
                              className="mt-2 h-3.5 w-3.5 shrink-0 rounded accent-[#1d5fd6]"
                            />
                          )}

                          {profile.avatarUrl ? (
                            <img
                              src={profile.avatarUrl}
                              alt=""
                              className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-slate-200"
                            />
                          ) : (
                            <div
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${avatarTone(profile.id)}`}
                            >
                              {profile.avatarInitials}
                            </div>
                          )}

                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[12.5px] font-bold text-slate-800">
                              {profile.fullName}
                            </p>
                            {profile.title && (
                              <p className="line-clamp-2 text-[11px] leading-snug text-slate-500">
                                {profile.title}
                              </p>
                            )}
                            <p className="mt-0.5 truncate text-[10.5px] text-slate-400">
                              {[profile.company, profile.location].filter(Boolean).join(' · ')}
                            </p>
                          </div>
                        </div>

                        {/* Optional company domain override for live Hunter/Apollo accuracy */}
                        {provider !== 'demo' && !enriched && (
                          <input
                            id={`rs-domain-${profile.id}`}
                            name={`domain-${profile.id}`}
                            aria-label={`Company domain for ${profile.fullName}`}
                            type="text"
                            value={domainOverrides[profile.id] ?? profile.companyDomain ?? ''}
                            onChange={(e) =>
                              setDomainOverrides((prev) => ({
                                ...prev,
                                [profile.id]: e.target.value,
                              }))
                            }
                            placeholder="Company domain (e.g. stripe.com)"
                            className="w-full rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-700 outline-none focus:border-[#1d5fd6] focus:bg-white"
                          />
                        )}

                        {/* Revealed contacts block */}
                        {enriched && (
                          <div className="space-y-1.5 rounded-lg border border-slate-200/80 bg-slate-50 p-2">
                            {enriched.emails.length === 0 && enriched.phones.length === 0 && (
                              <p className="text-[11px] text-slate-500">
                                {enriched.creditsNote || 'No contact info returned for this profile.'}
                              </p>
                            )}
                            {enriched.emails.map((email) => (
                              <div
                                key={email.address}
                                className="flex items-center justify-between gap-2 text-[11.5px]"
                              >
                                <span className="flex min-w-0 items-center gap-1.5 truncate">
                                  <Mail className="h-3.5 w-3.5 shrink-0 text-[#1d5fd6]" />
                                  <span className="truncate font-medium text-slate-800">
                                    {email.address}
                                  </span>
                                  {email.status === 'verified' && (
                                    <span className="shrink-0 rounded bg-emerald-100 px-1 py-0.5 text-[9px] font-bold text-emerald-700">
                                      VERIFIED
                                    </span>
                                  )}
                                  {email.status === 'demo' && (
                                    <span className="shrink-0 rounded bg-amber-100 px-1 py-0.5 text-[9px] font-bold text-amber-800">
                                      DEMO
                                    </span>
                                  )}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => copyValue(email.address, 'email')}
                                  aria-label={`Copy email ${email.address}`}
                                  className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-[#1d5fd6]"
                                >
                                  <Copy className="h-3 w-3" />
                                </button>
                              </div>
                            ))}
                            {enriched.phones.map((phone) => (
                              <div
                                key={phone}
                                className="flex items-center justify-between gap-2 text-[11.5px]"
                              >
                                <span className="flex items-center gap-1.5">
                                  <Phone className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                                  <span className="font-medium text-slate-800">{phone}</span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => copyValue(phone, 'phone')}
                                  aria-label={`Copy phone ${phone}`}
                                  className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-[#1d5fd6]"
                                >
                                  <Copy className="h-3 w-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        {error && (
                          <div className="flex items-start gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2 py-1.5 text-[11px] text-rose-700">
                            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <span>{error}</span>
                          </div>
                        )}

                        {/* Row actions */}
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onSaveContact(profile)}
                              className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
                                isSaved
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              {isSaved ? (
                                <BookmarkCheck className="h-3 w-3" />
                              ) : (
                                <Bookmark className="h-3 w-3" />
                              )}
                              <span>{isSaved ? 'Saved' : 'Save'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onUseInTemplate(profile)}
                              title="Fill outreach template with this person"
                              className="flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:border-[#1d5fd6] hover:text-[#1d5fd6]"
                            >
                              <MessageSquarePlus className="h-3 w-3" />
                              <span>Draft</span>
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRevealOne(profile)}
                            disabled={isLoading}
                            className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-60 ${
                              enriched
                                ? 'border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'bg-[#1d5fd6] text-white hover:bg-[#174db0]'
                            }`}
                          >
                            {isLoading ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : enriched ? (
                              <Check className="h-3 w-3" />
                            ) : null}
                            <span>
                              {isLoading
                                ? 'Looking up...'
                                : enriched
                                  ? 'Re-check'
                                  : 'Reveal Contacts'}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
        </>
      )}
    </div>
  );
}
