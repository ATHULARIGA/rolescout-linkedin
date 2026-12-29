import type { FreshJobItem, FreshJobsResponse, TimeFilter } from './types.js';

export const WINDOW_TO_SECONDS: Record<TimeFilter, number> = {
  '1h': 3600,
  '12h': 43200,
  '24h': 86400,
};

export function classifyContract(rawLabels: string[]): boolean {
  const joined = rawLabels.join(' ').toLowerCase();
  return /\b(contract|contractor|freelance|c2c|w2|1099|temporary|temp|projekt|freiberufl)\b/.test(
    joined,
  );
}

export function formatRelativeAge(postedAtSec: number, nowSec = Math.floor(Date.now() / 1000)): string {
  const diff = Math.max(0, nowSec - postedAtSec);
  if (diff < 60) return 'just now';
  const mins = Math.floor(diff / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) {
    const remMins = mins % 60;
    return remMins > 0 && hours < 3 ? `${hours}h ${remMins}m ago` : `${hours}h ago`;
  }
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function filterAndSortFreshJobs(
  rawJobs: FreshJobItem[],
  options: {
    query?: string;
    location?: string;
    type?: 'all' | 'contract' | 'full_time';
    window: TimeFilter;
    nowSec?: number;
  },
): Pick<FreshJobsResponse, 'jobs' | 'counts'> {
  const nowSec = options.nowSec ?? Math.floor(Date.now() / 1000);
  const qTokens = (options.query ?? '')
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.replace(/[^a-z0-9+#.]/g, ''))
    .filter((t) => t.length >= 2 && t !== 'developer' && t !== 'engineer');
  const rawQueryTokens = (options.query ?? '')
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.replace(/[^a-z0-9+#.]/g, ''))
    .filter((t) => t.length >= 2);
  const tokens = qTokens.length ? qTokens : rawQueryTokens;
  const locFilter = (options.location ?? '').trim().toLowerCase();

  // Deduplicate by normalized company + title, keeping the newest entry.
  const dedup = new Map<string, FreshJobItem>();
  for (const job of rawJobs) {
    if (!job.postedAt || !Number.isFinite(job.postedAt)) continue;
    if (job.postedAt > nowSec + 300) continue; // Ignore bogus far-future timestamps.
    const key = `${job.company.toLowerCase().trim()}|${job.title.toLowerCase().trim()}`;
    const existing = dedup.get(key);
    if (!existing || job.postedAt > existing.postedAt) {
      dedup.set(key, job);
    }
  }

  const matched = Array.from(dedup.values()).filter((job) => {
    if (options.type === 'contract' && !job.isContract) return false;
    if (options.type === 'full_time' && job.isContract) return false;

    if (locFilter) {
      const hayLoc = `${job.location} ${job.remote ? 'remote' : ''}`.toLowerCase();
      if (!hayLoc.includes(locFilter)) return false;
    }

    if (tokens.length > 0) {
      const hay = `${job.title} ${job.company} ${job.employmentLabel}`.toLowerCase();
      const hitCount = tokens.filter((t) => hay.includes(t)).length;
      if (hitCount === 0) return false;
    }

    return true;
  });

  // Sort strictly newest first by exact publication timestamp.
  matched.sort((a, b) => b.postedAt - a.postedAt);

  const h1 = matched.filter((j) => nowSec - j.postedAt <= WINDOW_TO_SECONDS['1h']).length;
  const h12 = matched.filter((j) => nowSec - j.postedAt <= WINDOW_TO_SECONDS['12h']).length;
  const h24 = matched.filter((j) => nowSec - j.postedAt <= WINDOW_TO_SECONDS['24h']).length;
  const maxAge = WINDOW_TO_SECONDS[options.window];

  const windowed = matched.filter((j) => nowSec - j.postedAt <= maxAge);

  return {
    jobs: windowed.slice(0, 60),
    counts: {
      h1,
      h12,
      h24,
      totalMatched: matched.length,
    },
  };
}
