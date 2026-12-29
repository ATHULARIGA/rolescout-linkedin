import { classifyContract, filterAndSortFreshJobs } from '../src/lib/jobs.js';
import type { FreshJobItem, FreshJobsResponse, TimeFilter } from '../src/lib/types.js';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, x-rapidapi-key',
};

export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

function parseWindow(raw: string | null): TimeFilter {
  if (raw === '1h' || raw === '12h' || raw === '24h') return raw;
  return '24h';
}

function parseType(raw: string | null): 'all' | 'contract' | 'full_time' {
  if (raw === 'contract' || raw === 'full_time') return raw;
  return 'all';
}

async function fetchArbeitnow(): Promise<FreshJobItem[]> {
  const res = await fetch('https://www.arbeitnow.com/api/job-board-api', {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`Arbeitnow error (${res.status})`);
  const json = (await res.json()) as {
    data?: Array<{
      slug?: string;
      company_name?: string;
      title?: string;
      location?: string;
      remote?: boolean;
      job_types?: string[];
      url?: string;
      created_at?: number;
    }>;
  };
  return (json.data ?? [])
    .filter((d) => d.title && d.url && typeof d.created_at === 'number')
    .map((d) => {
      const types = Array.isArray(d.job_types) ? d.job_types : [];
      const isContract = classifyContract([d.title ?? '', ...types]);
      return {
        id: `arbeitnow:${d.slug || d.url}`,
        title: (d.title ?? '').trim(),
        company: (d.company_name ?? 'Unknown').trim(),
        location: (d.location || (d.remote ? 'Remote' : '')).trim(),
        remote: Boolean(d.remote),
        employmentLabel: isContract
          ? 'Contract'
          : types[0]?.split('(')[0].trim() || 'Full-time',
        isContract,
        url: d.url ?? '',
        source: 'Arbeitnow',
        postedAt: d.created_at ?? 0,
      };
    });
}

async function fetchJobicy(query: string): Promise<FreshJobItem[]> {
  const params = new URLSearchParams();
  params.set('count', '50');
  const trimmed = query.trim();
  if (trimmed) {
    // Jobicy tag filter matches single primary keyword cleanly; fallback is unfiltered if empty.
    const primary = trimmed.split(/\s+/)[0];
    if (primary && primary.length >= 3) params.set('tag', primary.toLowerCase());
  }
  const url = `https://jobicy.com/api/v2/remote-jobs?${params.toString()}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Jobicy error (${res.status})`);
  const json = (await res.json()) as {
    jobs?: Array<{
      id?: number | string;
      companyName?: string;
      jobTitle?: string;
      jobGeo?: string;
      jobType?: string[];
      url?: string;
      pubDate?: string;
    }>;
  };
  return (json.jobs ?? [])
    .filter((d) => d.jobTitle && d.url && d.pubDate)
    .map((d) => {
      const types = Array.isArray(d.jobType) ? d.jobType : [];
      const isContract = classifyContract([d.jobTitle ?? '', ...types]);
      const ms = Date.parse(d.pubDate ?? '');
      return {
        id: `jobicy:${d.id ?? d.url}`,
        title: (d.jobTitle ?? '').trim(),
        company: (d.companyName ?? 'Unknown').trim(),
        location: (d.jobGeo || 'Remote').trim(),
        remote: true,
        employmentLabel: isContract ? 'Contract' : types[0] || 'Full-Time',
        isContract,
        url: d.url ?? '',
        source: 'Jobicy',
        postedAt: Number.isFinite(ms) ? Math.floor(ms / 1000) : 0,
      };
    });
}

async function fetchJSearch(
  query: string,
  location: string,
  type: 'all' | 'contract' | 'full_time',
  apiKey: string,
): Promise<FreshJobItem[]> {
  const params = new URLSearchParams();
  const baseQuery = [query.trim() || 'Software Developer', location.trim()]
    .filter(Boolean)
    .join(' in ');
  params.set('query', baseQuery);
  params.set('page', '1');
  params.set('num_pages', '2');
  params.set('date_posted', 'today');
  if (type === 'contract') params.set('employment_types', 'CONTRACTOR');
  if (type === 'full_time') params.set('employment_types', 'FULLTIME');

  const res = await fetch(`https://jsearch.p.rapidapi.com/search?${params.toString()}`, {
    headers: {
      'X-RapidAPI-Key': apiKey,
      'X-RapidAPI-Host': 'jsearch.p.rapidapi.com',
    },
  });
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new Error(`RapidAPI JSearch rejected the API key (${res.status}).`);
    }
    if (res.status === 429) {
      throw new Error('RapidAPI JSearch rate limit reached (429).');
    }
    throw new Error(`JSearch error (${res.status}).`);
  }
  const json = (await res.json()) as {
    data?: Array<{
      job_id?: string;
      job_title?: string;
      employer_name?: string;
      job_city?: string | null;
      job_state?: string | null;
      job_country?: string | null;
      job_is_remote?: boolean;
      job_employment_type?: string | null;
      job_apply_link?: string | null;
      job_publisher?: string | null;
      job_posted_at_timestamp?: number | null;
    }>;
  };
  return (json.data ?? [])
    .filter((d) => d.job_title && d.job_apply_link && typeof d.job_posted_at_timestamp === 'number')
    .map((d) => {
      const empRaw = d.job_employment_type ?? '';
      const isContract = classifyContract([d.job_title ?? '', empRaw]);
      const loc = [d.job_city, d.job_state, d.job_country].filter(Boolean).join(', ');
      return {
        id: `jsearch:${d.job_id || d.job_apply_link}`,
        title: (d.job_title ?? '').trim(),
        company: (d.employer_name ?? 'Unknown').trim(),
        location: loc || (d.job_is_remote ? 'Remote' : ''),
        remote: Boolean(d.job_is_remote),
        employmentLabel: isContract ? 'Contract' : empRaw || 'Full-time',
        isContract,
        url: d.job_apply_link ?? '',
        source: d.job_publisher || 'JSearch',
        postedAt: d.job_posted_at_timestamp ?? 0,
      };
    });
}

export async function GET(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const query = url.searchParams.get('q') ?? '';
    const location = url.searchParams.get('location') ?? '';
    const windowParam = parseWindow(url.searchParams.get('window'));
    const typeParam = parseType(url.searchParams.get('type'));
    const sourcePref = url.searchParams.get('source') ?? 'auto';

    // Never log or persist user-supplied keys.
    const headerKey = request.headers.get('x-rapidapi-key')?.trim() ?? '';
    const rapidApiKey = headerKey || (process.env.RAPIDAPI_KEY ?? '').trim();

    const useJSearch = Boolean(rapidApiKey) && sourcePref !== 'public';

    let rawJobs: FreshJobItem[] = [];
    let sources: string[] = [];
    let notice: string | undefined;

    if (useJSearch) {
      rawJobs = await fetchJSearch(query, location, typeParam, rapidApiKey);
      sources = Array.from(new Set(rawJobs.map((j) => j.source))).slice(0, 5);
      if (!sources.length) sources = ['JSearch'];
      notice = 'Live multi-board feed (LinkedIn, Indeed, Glassdoor) strictly filtered by exact publication timestamp.';
    } else {
      const settled = await Promise.allSettled([
        fetchArbeitnow(),
        fetchJobicy(query),
      ]);
      const names = ['Arbeitnow', 'Jobicy'];
      settled.forEach((res, idx) => {
        if (res.status === 'fulfilled') {
          rawJobs.push(...res.value);
          sources.push(names[idx]);
        } else {
          console.error(`[api/jobs] ${names[idx]} failed:`, res.reason);
        }
      });
      if (sources.length === 0) {
        return Response.json(
          { ok: false, error: 'Public job feeds are temporarily unavailable. Please retry.' } satisfies Partial<FreshJobsResponse>,
          { status: 502, headers: CORS_HEADERS },
        );
      }
      notice =
        'Live public tech feeds (exact timestamps, sorted newest first). Add a RapidAPI JSearch key in Settings (or RAPIDAPI_KEY on Vercel) to pull LinkedIn, Indeed & Glassdoor jobs.';
    }

    const { jobs, counts } = filterAndSortFreshJobs(rawJobs, {
      query,
      location,
      type: typeParam,
      window: windowParam,
    });

    const payload: FreshJobsResponse = {
      ok: true,
      sourceMode: useJSearch ? 'jsearch' : 'public',
      sources,
      window: windowParam,
      generatedAt: Math.floor(Date.now() / 1000),
      counts,
      jobs,
      notice,
    };

    return Response.json(payload, {
      headers: {
        ...CORS_HEADERS,
        'Cache-Control':
          !useJSearch && !headerKey
            ? 's-maxage=60, stale-while-revalidate=120'
            : 'no-store',
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load fresh jobs.';
    console.error('[api/jobs]', message);
    return Response.json({ ok: false, error: message }, { status: 502, headers: CORS_HEADERS });
  }
}
