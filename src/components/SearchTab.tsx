import { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  ExternalLink,
  Filter,
  Info,
  Link2,
  MapPin,
  MoreHorizontal,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  Trash2,
  X,
} from 'lucide-react';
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
  isWebApp?: boolean;
  onChangePrefs: (next: SearchPreferences) => void;
  onAddCustomRole: (title: string) => void;
  onDeleteRole: (categoryId: string, roleId: string) => void;
  onOpenFreshJobs: () => void;
  onNotify: (msg: string) => void;
}

const MAX_DAILY_PACK = 6;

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
  isWebApp = false,
  onChangePrefs,
  onAddCustomRole,
  onDeleteRole,
  onOpenFreshJobs,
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

  const setTimeFilter = (timeFilter: TimeFilter) =>
    onChangePrefs({ ...prefs, timeFilter });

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

  return (
    <div className={isWebApp ? 'space-y-4 p-4 md:p-5' : 'space-y-3 p-3'}>
      {/* Main JobMate-style card */}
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
            {/* Time Filter */}
            <div className={`${isWebApp ? 'mb-2' : 'mt-3.5 mb-2'} flex items-center justify-between`}>
              <div className="flex items-center gap-1.5 text-[13px] font-bold text-[#1d5fd6]">
                <Clock className="h-3.5 w-3.5" />
                <span>Time Filter</span>
              </div>
              {prefs.timeFilter !== '24h' && (
                <span
                  className="flex items-center gap-1 text-[10px] font-medium text-amber-700"
                  title="LinkedIn's signed-in AI Job Search collapses 1h/12h/24h into Past 24 hours. Use Fresh Jobs for strict timestamp filtering."
                >
                  <Info className="h-3 w-3" />
                  LinkedIn rounds to 24h
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {TIME_OPTIONS.map((opt) => {
                const active = prefs.timeFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setTimeFilter(opt.value)}
                    className={`rounded-lg border px-2 py-2 text-[12px] font-semibold transition ${
                      active
                        ? 'border-[#1d5fd6] bg-[#1d5fd6] text-white shadow-sm'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Honest LinkedIn AI Job Search notice when 1h / 12h is selected */}
        {prefs.timeFilter !== '24h' && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] leading-snug text-amber-900">
            <span>
              <strong>Note:</strong> Signed-in LinkedIn AI Job Search collapses 1h/12h to <strong>Past 24 hours</strong> and ignores sort-by-date. Posts still sorts <strong>Latest</strong>.
            </span>
            <button
              type="button"
              onClick={onOpenFreshJobs}
              className="shrink-0 rounded-md bg-amber-600 px-2 py-1 text-[10.5px] font-bold text-white transition hover:bg-amber-700"
            >
              Use Fresh Jobs &rarr;
            </button>
          </div>
        )}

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
                  Exclude <strong>&ldquo;open to work&rdquo;</strong> / <code>#opentowork</code> posts (cuts non-hiring noise)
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
            <span>Job Categories</span>
          </div>
          <span className="text-[11px] text-slate-400">
            {prefs.employmentType === 'contract' ? 'Contract' : 'Full Time'} ·{' '}
            {getTimeFilterLabel(prefs.timeFilter)}
            {pinnedRoles.length === 0 && ' · Star roles for Daily Pack'}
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
