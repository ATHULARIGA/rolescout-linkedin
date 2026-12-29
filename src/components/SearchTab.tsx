import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  ExternalLink,
  Filter,
  Loader2,
  Link2,
  MapPin,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { formatRelativeAge } from '../lib/jobs';
import {
  buildJobBoardUrl,
  buildLinkedInJobsUrl,
  buildLinkedInPostsUrl,
  buildPostsBooleanQuery,
  getTimeFilterLabel,
  openMultipleUrls,
  openUrlInNewTab,
} from '../lib/linkedin';
import type {
  EmploymentType,
  FreshJobsResponse,
  JobBoardId,
  JobCategory,
  SearchPreferences,
  TimeFilter,
  WorkMode,
} from '../lib/types';
import { DynamicIcon } from './Icon';

interface SearchTabProps {
  prefs: SearchPreferences;
  categories: JobCategory[];
  jobsApiKey: string;
  isWebApp?: boolean;
  onChangePrefs: (next: SearchPreferences) => void;
  onAddCustomRole: (title: string) => void;
  onDeleteRole: (categoryId: string, roleId: string) => void;
  onOpenSettings: () => void;
  onNotify: (msg: string) => void;
}

const MAX_DAILY_PACK = 6;

const API_BASE =
  typeof document !== 'undefined' && document.body.dataset.context === 'webapp'
    ? ''
    : 'https://rolescout-linkedin.vercel.app';

const TIME_OPTIONS: Array<{ value: TimeFilter; label: string }> = [
  { value: '1h', label: 'Last Hour' },
  { value: '12h', label: 'Last 12 Hours' },
  { value: '24h', label: 'Last 24 Hours' },
];

const WORK_MODES: Array<{ value: WorkMode; label: string }> = [
  { value: 'any', label: 'Any' },
  { value: 'remote', label: 'Remote' },
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'onsite', label: 'On-site' },
];

const EXTRA_BOARDS: Array<{ id: JobBoardId; label: string; hint: string }> = [
  { id: 'indeed', label: 'Indeed', hint: '24h' },
  { id: 'naukri', label: 'Naukri', hint: 'India · 1d' },
  { id: 'dice', label: 'Dice', hint: 'US Contract/FT' },
  { id: 'wellfound', label: 'Wellfound', hint: 'Startups' },
];

export function SearchTab({
  prefs,
  categories,
  jobsApiKey,
  isWebApp = false,
  onChangePrefs,
  onAddCustomRole,
  onDeleteRole,
  onOpenSettings,
  onNotify,
}: SearchTabProps) {
  const [customInput, setCustomInput] = useState('');
  const [filterText, setFilterText] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [openMenuRoleId, setOpenMenuRoleId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    const initial = new Set<string>(['backend']);
    const customCat = categories.find((c) => c.id === 'custom');
    if (customCat?.roles.length) initial.add('custom');
    return initial;
  });

  // Strict 1h / 12h / 24h live feed directly inside Search tab
  const [feedExpanded, setFeedExpanded] = useState(true);
  const [feedQuery, setFeedQuery] = useState('');
  const [feedType, setFeedType] = useState<'all' | 'contract' | 'full_time'>('all');
  const [feedLoading, setFeedLoading] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [feedData, setFeedData] = useState<FreshJobsResponse | null>(null);

  const fetchLiveFeed = useCallback(
    async (opts?: {
      q?: string;
      win?: TimeFilter;
      type?: 'all' | 'contract' | 'full_time';
    }) => {
      const q = opts?.q ?? feedQuery;
      const win = opts?.win ?? prefs.timeFilter;
      const typ = opts?.type ?? feedType;

      setFeedLoading(true);
      setFeedError(null);
      try {
        const params = new URLSearchParams();
        if (q.trim()) params.set('q', q.trim());
        if (prefs.location.trim()) params.set('location', prefs.location.trim());
        params.set('window', win);
        params.set('type', typ);

        const res = await fetch(`${API_BASE}/api/jobs?${params.toString()}`, {
          headers: jobsApiKey.trim()
            ? { 'x-rapidapi-key': jobsApiKey.trim() }
            : undefined,
        });
        const json = (await res.json().catch(() => null)) as FreshJobsResponse | null;
        if (!res.ok || !json?.ok) {
          throw new Error(json?.error || `Failed to load live feed (${res.status}).`);
        }
        setFeedData(json);
      } catch (err) {
        setFeedError(err instanceof Error ? err.message : 'Could not fetch live jobs.');
      } finally {
        setFeedLoading(false);
      }
    },
    [feedQuery, feedType, prefs.timeFilter, prefs.location, jobsApiKey],
  );

  useEffect(() => {
    fetchLiveFeed({ win: prefs.timeFilter, type: feedType });
    // Re-run strictly whenever the Search tab's Time Filter, feed type, or API key changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefs.timeFilter, feedType, jobsApiKey]);

  useEffect(() => {
    if (!openMenuRoleId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuRoleId(null);
    };
    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-role-menu]')) {
        setOpenMenuRoleId(null);
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('click', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('click', onClick);
    };
  }, [openMenuRoleId]);

  const pinnedRoles = prefs.pinnedRoles ?? [];
  const pinnedSet = useMemo(() => new Set(pinnedRoles), [pinnedRoles]);

  const handleTogglePin = (roleTitle: string) => {
    if (pinnedSet.has(roleTitle)) {
      onChangePrefs({
        ...prefs,
        pinnedRoles: pinnedRoles.filter((t) => t !== roleTitle),
      });
      onNotify(`Removed "${roleTitle}" from Daily Pack`);
      return;
    }
    if (pinnedRoles.length >= MAX_DAILY_PACK) {
      onNotify(`Daily Pack supports up to ${MAX_DAILY_PACK} roles so tabs stay fast.`);
      return;
    }
    onChangePrefs({
      ...prefs,
      pinnedRoles: [...pinnedRoles, roleTitle],
    });
    onNotify(`Added "${roleTitle}" to Daily Pack`);
  };

  const handleLaunchDailyPack = (kind: 'posts' | 'jobs') => {
    if (!pinnedRoles.length) return;
    const urls = pinnedRoles.map((title) =>
      kind === 'posts'
        ? buildLinkedInPostsUrl(title, prefs)
        : buildLinkedInJobsUrl(title, prefs),
    );
    const isExt = openMultipleUrls(urls);
    onNotify(
      isExt
        ? `Opened ${urls.length} ${kind === 'posts' ? 'Posts' : 'Jobs'} tabs`
        : `Launched ${urls.length} ${kind === 'posts' ? 'Posts' : 'Jobs'} searches (allow pop-ups if only 1 opened)`,
    );
  };

  const handleToggleCategory = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleAdd = () => {
    const trimmed = customInput.trim();
    if (!trimmed) return;
    onAddCustomRole(trimmed);
    setCustomInput('');
    setExpandedIds((prev) => new Set(prev).add('custom'));
  };

  const setEmploymentType = (employmentType: EmploymentType) =>
    onChangePrefs({ ...prefs, employmentType });

  const setTimeFilter = (timeFilter: TimeFilter) => {
    onChangePrefs({ ...prefs, timeFilter });
    setFeedExpanded(true);
  };

  const filteredCategories = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return categories;
    return categories
      .map((cat) => {
        if (cat.name.toLowerCase().includes(q)) return cat;
        const matchingRoles = cat.roles.filter((r) =>
          r.title.toLowerCase().includes(q),
        );
        return matchingRoles.length ? { ...cat, roles: matchingRoles } : null;
      })
      .filter((cat): cat is JobCategory => cat !== null);
  }, [categories, filterText]);

  const handleCopyBoolean = async (roleTitle: string) => {
    const query = buildPostsBooleanQuery(roleTitle, prefs);
    try {
      await navigator.clipboard.writeText(query);
      onNotify(`Copied Boolean query for "${roleTitle}"`);
    } catch {
      onNotify('Clipboard access blocked in this context.');
    }
    setOpenMenuRoleId(null);
  };

  const handleCopyJobsUrl = async (roleTitle: string) => {
    const url = buildLinkedInJobsUrl(roleTitle, prefs);
    try {
      await navigator.clipboard.writeText(url);
      onNotify(`Copied Jobs URL (${prefs.timeFilter}) — paste in Incognito for classic filtering`);
    } catch {
      onNotify('Clipboard access blocked in this context.');
    }
    setOpenMenuRoleId(null);
  };

  const handleCopyJobLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      onNotify('Copied job link');
    } catch {
      onNotify('Clipboard access blocked.');
    }
  };

  const pillCount = (tf: TimeFilter): number | null => {
    if (!feedData) return null;
    if (tf === '1h') return feedData.counts.h1;
    if (tf === '12h') return feedData.counts.h12;
    return feedData.counts.h24;
  };

  return (
    <div className={isWebApp ? 'space-y-4 p-4 md:p-5' : 'space-y-3 p-3'}>
      {/* Main Search Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-4">
        <div className={isWebApp ? 'grid gap-4 md:grid-cols-2' : ''}>
          <div>
            {/* Search Filters */}
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[13px] font-bold text-[#1d5fd6]">
                <Filter className="h-3.5 w-3.5 fill-[#1d5fd6]/15" />
                <span>Search Filters</span>
              </div>
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <SlidersHorizontal className="h-3 w-3" />
                <span>{showAdvanced ? 'Hide options' : 'Location & Mode'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setEmploymentType('contract')}
                className={`rounded-lg border px-3 py-2 text-[13px] font-semibold transition ${
                  prefs.employmentType === 'contract'
                    ? 'border-[#1d5fd6] bg-[#1d5fd6] text-white shadow-sm'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                Contract
              </button>
              <button
                type="button"
                onClick={() => setEmploymentType('full_time')}
                className={`rounded-lg border px-3 py-2 text-[13px] font-semibold transition ${
                  prefs.employmentType === 'full_time'
                    ? 'border-[#1d5fd6] bg-[#1d5fd6] text-white shadow-sm'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                Full Time
              </button>
            </div>
          </div>

          <div>
            {/* Time Filter (strictly controls Live Results below) */}
            <div className={`${isWebApp ? 'mb-2' : 'mt-3.5 mb-2'} flex items-center justify-between`}>
              <div className="flex items-center gap-1.5 text-[13px] font-bold text-[#1d5fd6]">
                <Clock className="h-3.5 w-3.5" />
                <span>Time Filter</span>
              </div>
              <span className="text-[10px] font-medium text-slate-400">
                Strict cutoff in live feed
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {TIME_OPTIONS.map((opt) => {
                const active = prefs.timeFilter === opt.value;
                const count = pillCount(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setTimeFilter(opt.value)}
                    className={`flex items-center justify-center gap-1 rounded-lg border px-1.5 py-2 text-[11.5px] font-semibold transition ${
                      active
                        ? 'border-[#1d5fd6] bg-[#1d5fd6] text-white shadow-sm'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {count !== null && (
                      <span
                        className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9.5px] font-bold leading-none ${
                          active
                            ? 'bg-white/25 text-white'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Collapsible Location & Work Mode row */}
        {showAdvanced && (
          <div className="mt-3 rounded-lg border border-slate-200/80 bg-slate-50 p-2.5 space-y-2.5">
            <div>
              <label
                htmlFor="rs-location"
                className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600"
              >
                <MapPin className="h-3 w-3 text-[#1d5fd6]" />
                Location (optional)
              </label>
              <input
                id="rs-location"
                name="location"
                type="text"
                value={prefs.location}
                onChange={(e) => onChangePrefs({ ...prefs, location: e.target.value })}
                placeholder="e.g. United States, Austin, TX"
                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[12px] text-slate-800 outline-none focus:border-[#1d5fd6]"
              />
            </div>

            <div>
              <span className="mb-1 block text-[11px] font-semibold text-slate-600">
                Work Mode
              </span>
              <div className="grid grid-cols-4 gap-1">
                {WORK_MODES.map((mode) => (
                  <button
                    key={mode.value}
                    type="button"
                    onClick={() => onChangePrefs({ ...prefs, workMode: mode.value })}
                    className={`rounded-md border py-1 text-[11px] font-medium transition ${
                      prefs.workMode === mode.value
                        ? 'border-[#1d5fd6] bg-blue-50 text-[#1d5fd6]'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 border-t border-slate-200/70 pt-2">
              <label className="flex cursor-pointer items-start gap-2 text-[11px] leading-snug text-slate-600">
                <input
                  id="rs-exclude-otw"
                  name="excludeOpenToWork"
                  type="checkbox"
                  checked={prefs.excludeOpenToWork}
                  onChange={(e) =>
                    onChangePrefs({ ...prefs, excludeOpenToWork: e.target.checked })
                  }
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded accent-[#1d5fd6]"
                />
                <span>
                  Exclude <code>#opentowork</code> posts (optional — turn off if LinkedIn returns 0 results)
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2 text-[11px] leading-snug text-slate-600">
                <input
                  id="rs-recruiter-contact"
                  name="recruiterContactOnly"
                  type="checkbox"
                  checked={prefs.recruiterContactOnly}
                  onChange={(e) =>
                    onChangePrefs({
                      ...prefs,
                      recruiterContactOnly: e.target.checked,
                    })
                  }
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded accent-[#1d5fd6]"
                />
                <span>
                  Prioritize posts with recruiter contact / resume instructions (<code>send resume</code>, <code>email</code>, <code>DM me</code>, <code>@</code>)
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2 text-[11px] leading-snug text-slate-600">
                <input
                  id="rs-contract-keyword"
                  name="includeContractKeyword"
                  type="checkbox"
                  checked={prefs.includeContractKeyword}
                  onChange={(e) =>
                    onChangePrefs({
                      ...prefs,
                      includeContractKeyword: e.target.checked,
                    })
                  }
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded accent-[#1d5fd6]"
                />
                <span>
                  Append <strong>contract</strong> keyword in Jobs (keeps contract roles when LinkedIn&apos;s AI search drops the filter)
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2 text-[11px] leading-snug text-slate-600">
                <input
                  id="rs-exact-phrase"
                  name="exactPhrase"
                  type="checkbox"
                  checked={prefs.exactPhrase}
                  onChange={(e) =>
                    onChangePrefs({ ...prefs, exactPhrase: e.target.checked })
                  }
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded accent-[#1d5fd6]"
                />
                <span>Use exact quoted role phrase in Posts (fewer, stricter matches)</span>
              </label>

              <label className="flex cursor-pointer items-start gap-2 text-[11px] leading-snug text-slate-600">
                <input
                  id="rs-strict-hiring"
                  name="strictHiringPosts"
                  type="checkbox"
                  checked={prefs.strictHiringPosts}
                  onChange={(e) =>
                    onChangePrefs({ ...prefs, strictHiringPosts: e.target.checked })
                  }
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded accent-[#1d5fd6]"
                />
                <span>Require hiring intent keywords (hiring / urgent / requirement) in Posts</span>
              </label>
            </div>

            <div className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[10px] leading-snug text-slate-500">
              <span className="font-semibold text-slate-600">Posts query preview: </span>
              <code>{buildPostsBooleanQuery('Java Developer', prefs)}</code>
            </div>
          </div>
        )}

        {/* Inline Strict Timestamp Live Results (merged from Fresh Jobs tab!) */}
        <div className="mt-3.5 overflow-hidden rounded-lg border border-slate-200 bg-slate-50/60">
          <div className="flex items-center justify-between gap-2 px-3 py-2">
            <button
              type="button"
              onClick={() => setFeedExpanded((v) => !v)}
              className="flex min-w-0 flex-1 items-center gap-2 text-left"
            >
              <Clock className="h-3.5 w-3.5 shrink-0 text-[#107c41]" />
              <span className="truncate text-[12.5px] font-bold text-slate-800">
                Live Jobs · {getTimeFilterLabel(prefs.timeFilter)} Only
              </span>
              {feedData && (
                <span className="shrink-0 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-[#107c41] border border-emerald-200">
                  {feedData.jobs.length}
                </span>
              )}
              {feedExpanded ? (
                <ChevronUp className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              )}
            </button>

            <button
              type="button"
              onClick={() => fetchLiveFeed()}
              disabled={feedLoading}
              aria-label="Refresh live jobs"
              title="Refresh live jobs"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-[#1d5fd6] disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${feedLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {feedExpanded && (
            <div className="space-y-2 border-t border-slate-200 bg-white p-2.5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  fetchLiveFeed({ q: feedQuery });
                }}
                className="flex flex-wrap gap-1.5"
              >
                <div className="relative min-w-[140px] flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    id="rs-live-query"
                    name="liveQuery"
                    aria-label="Filter live jobs by keyword"
                    type="text"
                    value={feedQuery}
                    onChange={(e) => setFeedQuery(e.target.value)}
                    placeholder="Filter live feed (e.g. Java, Python)"
                    className="w-full rounded-md border border-slate-200 bg-slate-50 py-1.5 pr-2.5 pl-8 text-[11.5px] outline-none focus:border-[#1d5fd6] focus:bg-white"
                  />
                </div>
                <select
                  id="rs-live-type"
                  name="liveType"
                  aria-label="Filter live jobs by type"
                  value={feedType}
                  onChange={(e) =>
                    setFeedType(e.target.value as 'all' | 'contract' | 'full_time')
                  }
                  className="rs-select rounded-md border border-slate-200 bg-white py-1.5 pl-2 text-[11.5px] text-slate-700 outline-none focus:border-[#1d5fd6]"
                >
                  <option value="all">All Types</option>
                  <option value="contract">Contract</option>
                  <option value="full_time">Full-Time</option>
                </select>
                <button
                  type="submit"
                  disabled={feedLoading}
                  className="rounded-md bg-[#107c41] px-2.5 py-1.5 text-[11.5px] font-semibold text-white hover:bg-[#0c6233] disabled:opacity-50"
                >
                  Go
                </button>
              </form>

              <p className="text-[10.5px] leading-snug text-slate-500">
                Strictly filtered by exact timestamp (<strong>{getTimeFilterLabel(prefs.timeFilter)}</strong> never shows older 2h/3h/22h jobs).{' '}
                {feedData?.sourceMode === 'jsearch' ? (
                  <span>Source: JSearch ({feedData.sources.join(', ')}).</span>
                ) : (
                  <>
                    Sources: {feedData?.sources.join(', ') || 'Arbeitnow, Jobicy'}.{' '}
                    <button
                      type="button"
                      onClick={onOpenSettings}
                      className="font-semibold text-[#1d5fd6] hover:underline"
                    >
                      Add JSearch key
                    </button>{' '}
                    for LinkedIn/Indeed.
                  </>
                )}
              </p>

              {feedError && (
                <div className="flex items-start gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11px] text-rose-700">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{feedError}</span>
                </div>
              )}

              {feedLoading && !feedData && (
                <div className="flex items-center justify-center py-5 text-[11.5px] text-slate-500">
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin text-[#1d5fd6]" />
                  Loading {getTimeFilterLabel(prefs.timeFilter).toLowerCase()} jobs...
                </div>
              )}

              {feedData && !feedError && feedData.jobs.length === 0 && (
                <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-4 text-center space-y-2">
                  <p className="text-[11.5px] font-semibold text-slate-700">
                    No jobs posted in the {getTimeFilterLabel(prefs.timeFilter).toLowerCase()} match this filter.
                  </p>
                  <div className="flex flex-wrap justify-center gap-1.5">
                    {prefs.timeFilter !== '12h' && feedData.counts.h12 > 0 && (
                      <button
                        type="button"
                        onClick={() => setTimeFilter('12h')}
                        className="rounded-md bg-[#107c41] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0c6233]"
                      >
                        Last 12 Hours ({feedData.counts.h12})
                      </button>
                    )}
                    {prefs.timeFilter !== '24h' && feedData.counts.h24 > 0 && (
                      <button
                        type="button"
                        onClick={() => setTimeFilter('24h')}
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Last 24 Hours ({feedData.counts.h24})
                      </button>
                    )}
                  </div>
                </div>
              )}

              {feedData && !feedError && feedData.jobs.length > 0 && (
                <div
                  className={
                    isWebApp
                      ? 'grid max-h-[340px] items-start gap-2 overflow-y-auto pr-0.5 md:grid-cols-2 rs-scroll'
                      : 'max-h-[240px] space-y-1.5 overflow-y-auto pr-0.5 rs-scroll'
                  }
                >
                  {feedData.jobs.map((job) => {
                    const ageText = formatRelativeAge(job.postedAt, feedData.generatedAt);
                    const isUnderHour = feedData.generatedAt - job.postedAt <= 3600;
                    return (
                      <div
                        key={job.id}
                        className="rounded-lg border border-slate-200 bg-slate-50/60 p-2.5 space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-[12px] font-bold text-slate-800">
                              {job.title}
                            </p>
                            <p className="truncate text-[11px] text-slate-500">
                              {job.company}
                              {job.location ? ` · ${job.location}` : ''}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${
                              isUnderHour
                                ? 'border-emerald-200 bg-emerald-50 text-[#107c41]'
                                : 'border-blue-200 bg-blue-50 text-[#1d5fd6]'
                            }`}
                          >
                            {ageText}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="flex items-center gap-1 text-[10px] text-slate-500">
                            <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-semibold">
                              {job.source}
                            </span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5">
                              {job.employmentLabel}
                            </span>
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleCopyJobLink(job.url)}
                              aria-label={`Copy link for ${job.title}`}
                              className="rounded border border-slate-200 bg-white p-1 text-slate-500 hover:text-[#1d5fd6]"
                            >
                              <Copy className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openUrlInNewTab(job.url)}
                              className="flex items-center gap-1 rounded bg-[#107c41] px-2 py-1 text-[10.5px] font-semibold text-white hover:bg-[#0c6233]"
                            >
                              <span>View</span>
                              <ExternalLink className="h-2.5 w-2.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Daily Pack (pinned roles quick launcher) */}
        {pinnedRoles.length > 0 && (
          <div className="mt-3.5 rounded-lg border border-amber-200 bg-amber-50/60 p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[12px] font-bold text-amber-900">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                <span>
                  Daily Pack ({pinnedRoles.length}/{MAX_DAILY_PACK})
                </span>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleLaunchDailyPack('posts')}
                  className="rounded-md bg-[#1d5fd6] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#174db0]"
                >
                  Open Posts ({pinnedRoles.length})
                </button>
                <button
                  type="button"
                  onClick={() => handleLaunchDailyPack('jobs')}
                  className="rounded-md bg-[#107c41] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#0c6233]"
                >
                  Open Jobs ({pinnedRoles.length})
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {pinnedRoles.map((title) => (
                <span
                  key={title}
                  className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700"
                >
                  <span>{title}</span>
                  <button
                    type="button"
                    onClick={() => handleTogglePin(title)}
                    aria-label={`Remove ${title} from Daily Pack`}
                    className="rounded-full text-slate-400 hover:text-rose-600"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Job Categories Header */}
        <div className="mt-4 mb-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[13px] font-bold text-[#1d5fd6]">
            <Briefcase className="h-3.5 w-3.5" />
            <span>LinkedIn Quick Launch</span>
          </div>
          <span className="text-[10.5px] text-slate-400">
            LinkedIn may show up to 24h
          </span>
        </div>

        {/* Add Custom Job Title */}
        <div className={isWebApp ? 'grid gap-2 md:grid-cols-2' : 'space-y-2'}>
          <div className="flex gap-2">
            <input
              id="rs-custom-title"
              name="customTitle"
              aria-label="Enter desired job title"
              type="text"
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAdd();
              }}
              placeholder="Enter Desired Job Title"
              className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[12.5px] text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-[#1d5fd6] focus:ring-2 focus:ring-blue-100"
            />
            <button
              type="button"
              onClick={handleAdd}
              disabled={!customInput.trim()}
              className="flex items-center gap-1 rounded-lg bg-[#1d5fd6] px-3.5 py-2 text-[12.5px] font-semibold text-white transition hover:bg-[#174db0] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
            </button>
          </div>

          {/* Filter roles inline */}
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              id="rs-role-filter"
              name="roleFilter"
              aria-label="Filter categories or roles"
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter categories or roles..."
              className="h-full w-full rounded-lg border border-transparent bg-slate-100/80 py-2 pr-3 pl-8 text-[12px] text-slate-700 placeholder:text-slate-400 outline-none focus:border-slate-300 focus:bg-white"
            />
          </div>
        </div>

        {/* Accordion Categories */}
        <div
          className={
            isWebApp
              ? 'mt-3 grid grid-cols-1 items-start gap-2.5 md:grid-cols-2'
              : 'mt-3 space-y-2'
          }
        >
          {filteredCategories.map((cat) => {
            const isExpanded =
              Boolean(filterText.trim()) || expandedIds.has(cat.id);
            return (
              <div
                key={cat.id}
                className="rounded-lg border border-slate-200 bg-slate-50/70"
              >
                <button
                  type="button"
                  onClick={() => handleToggleCategory(cat.id)}
                  className={`flex w-full items-center justify-between rounded-t-lg px-3 py-2.5 text-left transition ${
                    isExpanded
                      ? 'border-b border-slate-200 bg-slate-100/80'
                      : 'rounded-b-lg hover:bg-slate-100/70'
                  }`}
                >
                  <span className="flex items-center gap-2 text-[13px] font-semibold text-slate-800">
                    <DynamicIcon name={cat.icon} className="h-4 w-4 text-slate-700" />
                    <span>{cat.name}</span>
                    <span className="rounded-full bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                      {cat.roles.length}
                    </span>
                  </span>
                  {isExpanded ? (
                    <ChevronUp className="h-4 w-4 text-slate-500" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-slate-500" />
                  )}
                </button>

                {isExpanded && (
                  <div className="space-y-1.5 rounded-b-lg bg-white p-2">
                    {cat.roles.map((role) => {
                      const isPinned = pinnedSet.has(role.title);
                      const menuOpen = openMenuRoleId === role.id;
                      return (
                        <div
                          key={role.id}
                          className="group relative flex items-center justify-between gap-1.5 rounded-lg border border-slate-200/80 bg-white px-2 py-2 transition hover:border-slate-300 hover:bg-slate-50"
                        >
                          <div className="flex min-w-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleTogglePin(role.title)}
                              title={isPinned ? 'Remove from Daily Pack' : 'Pin to Daily Pack'}
                              aria-label={
                                isPinned
                                  ? `Unpin ${role.title} from Daily Pack`
                                  : `Pin ${role.title} to Daily Pack`
                              }
                              className={`shrink-0 rounded p-0.5 transition ${
                                isPinned
                                  ? 'text-amber-500 hover:bg-amber-50'
                                  : 'text-slate-300 hover:bg-slate-100 hover:text-amber-500'
                              }`}
                            >
                              <Star
                                className={`h-3.5 w-3.5 ${isPinned ? 'fill-amber-400' : ''}`}
                              />
                            </button>
                            <span className="truncate text-[12.5px] font-medium text-slate-800">
                              {role.title}
                            </span>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            {role.isCustom && (
                              <button
                                type="button"
                                onClick={() => onDeleteRole(cat.id, role.id)}
                                title="Remove custom title"
                                aria-label={`Remove custom title ${role.title}`}
                                className="rounded p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                openUrlInNewTab(
                                  buildLinkedInPostsUrl(role.title, prefs),
                                )
                              }
                              className="rounded-md bg-[#1d5fd6] px-2.5 py-1 text-[11.5px] font-semibold text-white transition hover:bg-[#174db0]"
                            >
                              Posts
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                openUrlInNewTab(
                                  buildLinkedInJobsUrl(role.title, prefs),
                                )
                              }
                              className="rounded-md bg-[#107c41] px-2.5 py-1 text-[11.5px] font-semibold text-white transition hover:bg-[#0c6233]"
                            >
                              Jobs
                            </button>
                            <div className="relative" data-role-menu>
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenMenuRoleId(menuOpen ? null : role.id)
                                }
                                title="More job boards & copy links"
                                aria-label={`More boards and actions for ${role.title}`}
                                className={`rounded-md border p-1 transition ${
                                  menuOpen
                                    ? 'border-[#1d5fd6] bg-blue-50 text-[#1d5fd6]'
                                    : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                                }`}
                              >
                                <MoreHorizontal className="h-3.5 w-3.5" />
                              </button>

                              {menuOpen && (
                                <div className="absolute right-0 z-30 mt-1 w-48 rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
                                  <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                                    Open on other boards
                                  </div>
                                  {EXTRA_BOARDS.map((board) => (
                                    <button
                                      key={board.id}
                                      type="button"
                                      onClick={() => {
                                        openUrlInNewTab(
                                          buildJobBoardUrl(board.id, role.title, prefs),
                                        );
                                        setOpenMenuRoleId(null);
                                      }}
                                      className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-[12px] font-medium text-slate-700 hover:bg-slate-100"
                                    >
                                      <span className="flex items-center gap-1.5">
                                        <ExternalLink className="h-3 w-3 text-slate-400" />
                                        {board.label}
                                      </span>
                                      <span className="text-[10px] text-slate-400">
                                        {board.hint}
                                      </span>
                                    </button>
                                  ))}
                                  <div className="my-1 border-t border-slate-100" />
                                  <button
                                    type="button"
                                    onClick={() => handleCopyBoolean(role.title)}
                                    className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-[11.5px] font-medium text-slate-600 hover:bg-slate-100"
                                  >
                                    <Copy className="h-3 w-3 text-slate-400" />
                                    Copy Posts Boolean
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyJobsUrl(role.title)}
                                    className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-[11.5px] font-medium text-slate-600 hover:bg-slate-100"
                                  >
                                    <Link2 className="h-3 w-3 text-slate-400" />
                                    Copy LinkedIn Jobs URL
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {filteredCategories.length === 0 && (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-6 text-center text-[12px] text-slate-500">
              No matching roles found. Press <strong>Add</strong> above to add{' '}
              <span className="font-semibold">&ldquo;{filterText.trim()}&rdquo;</span> as a custom title.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
