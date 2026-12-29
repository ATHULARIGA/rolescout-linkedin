import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { formatRelativeAge } from '../lib/jobs';
import { openUrlInNewTab } from '../lib/linkedin';
import type { FreshJobsResponse, TimeFilter } from '../lib/types';

interface FreshJobsTabProps {
  initialTimeFilter: TimeFilter;
  initialLocation: string;
  jobsApiKey: string;
  isWebApp?: boolean;
  onOpenSettings: () => void;
  onNotify: (msg: string) => void;
}

const API_BASE =
  typeof document !== 'undefined' && document.body.dataset.context === 'webapp'
    ? ''
    : 'https://rolescout-linkedin.vercel.app';

export function FreshJobsTab({
  initialTimeFilter,
  initialLocation,
  jobsApiKey,
  isWebApp = false,
  onOpenSettings,
  onNotify,
}: FreshJobsTabProps) {
  const [query, setQuery] = useState('');
  const [location, setLocation] = useState(initialLocation);
  const [typeFilter, setTypeFilter] = useState<'all' | 'contract' | 'full_time'>('all');
  const [windowFilter, setWindowFilter] = useState<TimeFilter>(initialTimeFilter);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<FreshJobsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchJobs = useCallback(
    async (opts?: { q?: string; loc?: string; win?: TimeFilter; type?: 'all' | 'contract' | 'full_time' }) => {
      const q = opts?.q ?? query;
      const loc = opts?.loc ?? location;
      const win = opts?.win ?? windowFilter;
      const typ = opts?.type ?? typeFilter;

      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (q.trim()) params.set('q', q.trim());
        if (loc.trim()) params.set('location', loc.trim());
        params.set('window', win);
        params.set('type', typ);

        const res = await fetch(`${API_BASE}/api/jobs?${params.toString()}`, {
          headers: jobsApiKey.trim()
            ? { 'x-rapidapi-key': jobsApiKey.trim() }
            : undefined,
        });
        const json = (await res.json().catch(() => null)) as FreshJobsResponse | null;
        if (!res.ok || !json?.ok) {
          throw new Error(json?.error || `Failed to load fresh jobs (${res.status}).`);
        }
        setData(json);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not fetch fresh jobs.');
      } finally {
        setLoading(false);
      }
    },
    [query, location, windowFilter, typeFilter, jobsApiKey],
  );

  useEffect(() => {
    fetchJobs();
    // Fetch on initial mount or when key/window/type changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [windowFilter, typeFilter, jobsApiKey]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchJobs({ q: query, loc: location });
  };

  const copyJobUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      onNotify('Copied job link');
    } catch {
      onNotify('Clipboard access blocked.');
    }
  };

  const counts = data?.counts ?? { h1: 0, h12: 0, h24: 0, totalMatched: 0 };

  return (
    <div className={isWebApp ? 'space-y-4 p-4 md:p-5' : 'space-y-3 p-3'}>
      {/* Filter Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-3 md:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-1.5 text-[14px] font-bold text-[#1d5fd6]">
              <Clock className="h-4 w-4" />
              <span>Fresh Jobs (Exact Timestamp Filter)</span>
            </h2>
            <p className="text-[11px] text-slate-500">
              Strictly enforces <strong>1h / 12h / 24h</strong> cutoffs &amp; sorts newest first — unlike LinkedIn&apos;s AI search redirect.
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenSettings}
              className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
            >
              {data?.sourceMode === 'jsearch' ? 'JSearch Active' : 'Connect JSearch'}
            </button>
            <button
              type="button"
              onClick={() => fetchJobs()}
              disabled={loading}
              aria-label="Refresh fresh jobs"
              title="Refresh fresh jobs"
              className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-[#1d5fd6] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Exact Time Window Pills with Live Counts */}
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: '1h', label: 'Last Hour', count: counts.h1 },
              { id: '12h', label: 'Last 12h', count: counts.h12 },
              { id: '24h', label: 'Last 24h', count: counts.h24 },
            ] as Array<{ id: TimeFilter; label: string; count: number }>
          ).map((item) => {
            const active = windowFilter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setWindowFilter(item.id)}
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-[12px] font-semibold transition ${
                  active
                    ? 'border-[#107c41] bg-[#107c41] text-white shadow-sm'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span>{item.label}</span>
                {data && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                      active ? 'bg-white/25 text-white' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Search Controls */}
        <form onSubmit={handleSubmit} className={isWebApp ? 'grid gap-2 md:grid-cols-[1fr_190px_auto_auto]' : 'space-y-2'}>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              id="rs-fresh-query"
              name="freshQuery"
              aria-label="Filter fresh jobs by keyword"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Keyword (e.g. Java, Python, Cloud, DevOps)"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-[12px] outline-none focus:border-[#1d5fd6] focus:bg-white"
            />
          </div>

          <div className="relative">
            <MapPin className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              id="rs-fresh-location"
              name="freshLocation"
              aria-label="Filter fresh jobs by location"
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Location (or Remote)"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-[12px] outline-none focus:border-[#1d5fd6] focus:bg-white"
            />
          </div>

          <select
            id="rs-fresh-type"
            name="freshType"
            aria-label="Filter fresh jobs by employment type"
            value={typeFilter}
            onChange={(e) =>
              setTypeFilter(e.target.value as 'all' | 'contract' | 'full_time')
            }
            className="rs-select rounded-lg border border-slate-200 bg-white py-1.5 pl-2.5 text-[12px] font-medium text-slate-700 outline-none focus:border-[#1d5fd6]"
          >
            <option value="all">All Types</option>
            <option value="contract">Contract Only</option>
            <option value="full_time">Full-Time</option>
          </select>

          <button
            type="submit"
            disabled={loading}
            className="flex items-center justify-center gap-1 rounded-lg bg-[#1d5fd6] px-3.5 py-1.5 text-[12px] font-semibold text-white transition hover:bg-[#174db0] disabled:opacity-50"
          >
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>Filter</span>
          </button>
        </form>

        {/* Source notice */}
        {data?.notice && (
          <div className="flex items-start gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] leading-snug text-slate-600">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1d5fd6]" />
            <span>
              {data.notice}{' '}
              <span className="font-semibold text-slate-700">
                Sources: {data.sources.join(', ')}.
              </span>
            </span>
          </div>
        )}
      </div>

      {/* Error State */}
      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-[12px] text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !data && (
        <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-10 text-[12.5px] text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#1d5fd6]" />
          Loading fresh jobs sorted newest first...
        </div>
      )}

      {/* Results List */}
      {data && !error && (
        <>
          {data.jobs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-8 text-center space-y-2.5">
              <p className="text-[13px] font-bold text-slate-800">
                No jobs posted in the {windowFilter === '1h' ? 'last hour' : windowFilter === '12h' ? 'last 12 hours' : 'last 24 hours'} match this filter.
              </p>
              <p className="text-[11.5px] text-slate-500">
                Exact timestamp filtering avoids showing older 22h jobs in the 1h view.
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {windowFilter !== '12h' && counts.h12 > 0 && (
                  <button
                    type="button"
                    onClick={() => setWindowFilter('12h')}
                    className="rounded-lg bg-[#107c41] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#0c6233]"
                  >
                    View Last 12h ({counts.h12})
                  </button>
                )}
                {windowFilter !== '24h' && counts.h24 > 0 && (
                  <button
                    type="button"
                    onClick={() => setWindowFilter('24h')}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    View Last 24h ({counts.h24})
                  </button>
                )}
                {query.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      fetchJobs({ q: '' });
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Clear Keyword
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className={isWebApp ? 'grid items-start gap-2.5 md:grid-cols-2' : 'space-y-2'}>
              {data.jobs.map((job) => {
                const ageText = formatRelativeAge(job.postedAt, data.generatedAt);
                const isVeryFresh = data.generatedAt - job.postedAt <= 3600;
                return (
                  <div
                    key={job.id}
                    className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition hover:border-slate-300 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-[13px] font-bold leading-snug text-slate-900">
                          {job.title}
                        </h3>
                        <p className="mt-0.5 truncate text-[12px] font-medium text-slate-600">
                          {job.company}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${
                          isVeryFresh
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-blue-200 bg-blue-50 text-[#1d5fd6]'
                        }`}
                      >
                        {ageText}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                      {job.location && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5">
                          {job.location}
                        </span>
                      )}
                      {job.remote && (
                        <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700">
                          Remote
                        </span>
                      )}
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600">
                        {job.employmentLabel}
                      </span>
                      <span className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                        {job.source}
                      </span>
                    </div>

                    <div className="flex items-center justify-end gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => copyJobUrl(job.url)}
                        aria-label={`Copy job link for ${job.title}`}
                        title="Copy job link"
                        className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-50 hover:text-[#1d5fd6]"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openUrlInNewTab(job.url)}
                        className="flex items-center gap-1 rounded-md bg-[#107c41] px-2.5 py-1 text-[11.5px] font-semibold text-white transition hover:bg-[#0c6233]"
                      >
                        <span>View Job</span>
                        <ExternalLink className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
