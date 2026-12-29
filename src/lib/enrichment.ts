import { extractLinkedInHandle, inferCompanyDomain } from './linkedin.js';
import type {
  DetectedProfile,
  EnrichedEmail,
  EnrichmentProvider,
  EnrichmentResult,
} from './types';

function simpleHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function generateDemoEnrichment(profile: DetectedProfile): EnrichmentResult {
  const slugFirst = (profile.firstName || 'alex').toLowerCase().replace(/[^a-z0-9]/g, '') || 'alex';
  const slugLast = (profile.lastName || 'sample').toLowerCase().replace(/[^a-z0-9]/g, '') || 'sample';
  const hash = simpleHash(profile.id || profile.fullName);
  const rawDomain = profile.companyDomain || inferCompanyDomain(profile.company) || 'example.com';
  // Clearly synthetic RFC 2606-style demo domain suffix so sample emails are unmistakably non-real.
  const demoDomain = rawDomain.endsWith('.example') ? rawDomain : `${rawDomain.replace(/\.[^.]+$/, '')}.example`;
  const mid = String(100 + (hash % 899));
  const last4 = String(1000 + ((hash >>> 8) % 8999));

  const emails: EnrichedEmail[] = [
    {
      address: `${slugFirst}.${slugLast}@${demoDomain}`,
      type: 'work',
      status: 'demo',
      confidence: 92,
    },
  ];

  if (hash % 2 === 0) {
    emails.push({
      address: `${slugFirst}.${slugLast[0]}@mail.example`,
      type: 'personal',
      status: 'demo',
      confidence: 74,
    });
  }

  return {
    provider: 'demo',
    isDemo: true,
    emails,
    phones: [`+1 (555) ${mid}-${last4}`],
    companyDomain: demoDomain,
    companyName: profile.company || undefined,
    jobTitle: profile.title || undefined,
    location: profile.location || undefined,
    creditsNote: 'Synthetic demo data (0 credits used)',
    revealedAt: new Date().toISOString(),
  };
}

function formatHttpError(providerLabel: string, status: number, detail?: string): Error {
  if (status === 401 || status === 403) {
    return new Error(`${providerLabel} rejected the API key (${status}). Check your key in Settings.`);
  }
  if (status === 402) {
    return new Error(`${providerLabel} account has insufficient credits (${status}).`);
  }
  if (status === 404) {
    return new Error(`No matching contact found in ${providerLabel}.`);
  }
  if (status === 429) {
    return new Error(`${providerLabel} rate limit reached (429). Please wait a moment and retry.`);
  }
  return new Error(
    `${providerLabel} error (${status})${detail ? `: ${detail}` : '.'}`,
  );
}

async function enrichWithHunter(
  profile: DetectedProfile,
  apiKey: string,
): Promise<EnrichmentResult> {
  const params = new URLSearchParams();
  const handle = extractLinkedInHandle(profile.linkedinUrl);
  const domain = profile.companyDomain || inferCompanyDomain(profile.company);

  if (domain) params.set('domain', domain);
  else if (profile.company) params.set('company', profile.company);

  if (profile.firstName && profile.lastName) {
    params.set('first_name', profile.firstName);
    params.set('last_name', profile.lastName);
  } else if (profile.fullName) {
    params.set('full_name', profile.fullName);
  }

  if (handle && !params.has('domain') && !params.has('company')) {
    params.set('linkedin_handle', handle);
  }

  if (!params.has('linkedin_handle') && !params.has('domain') && !params.has('company')) {
    throw new Error('Hunter needs a company/domain or a valid LinkedIn profile handle.');
  }

  const res = await fetch(`https://api.hunter.io/v2/email-finder?${params.toString()}`, {
    method: 'GET',
    headers: { 'X-API-KEY': apiKey },
  });

  if (!res.ok) {
    const body = await res.json().catch(() => null) as { errors?: Array<{ details?: string }> } | null;
    throw formatHttpError('Hunter.io', res.status, body?.errors?.[0]?.details);
  }

  const payload = await res.json() as {
    data?: {
      email?: string | null;
      score?: number;
      phone_number?: string | null;
      domain?: string | null;
      company?: string | null;
      position?: string | null;
      verification?: { status?: string | null };
    };
  };
  const d = payload.data;
  const emails: EnrichedEmail[] = [];

  if (d?.email) {
    const vStatus = d.verification?.status;
    emails.push({
      address: d.email,
      type: 'work',
      status:
        vStatus === 'valid'
          ? 'verified'
          : vStatus === 'accept_all' || (d.score ?? 0) >= 75
            ? 'likely'
            : 'unverified',
      confidence: typeof d.score === 'number' ? d.score : undefined,
    });
  }

  return {
    provider: 'hunter',
    isDemo: false,
    emails,
    phones: d?.phone_number ? [d.phone_number] : [],
    companyDomain: d?.domain ?? domain,
    companyName: d?.company ?? (profile.company || undefined),
    jobTitle: d?.position ?? (profile.title || undefined),
    creditsNote: emails.length ? 'Retrieved from Hunter.io' : 'No email returned by Hunter.io',
    revealedAt: new Date().toISOString(),
  };
}

async function enrichWithApollo(
  profile: DetectedProfile,
  apiKey: string,
  revealPersonalEmails: boolean,
): Promise<EnrichmentResult> {
  const domain = profile.companyDomain || inferCompanyDomain(profile.company);
  const body: Record<string, unknown> = {
    reveal_personal_emails: revealPersonalEmails,
    reveal_phone_number: false,
  };

  if (profile.linkedinUrl && /linkedin\.com\/in\//i.test(profile.linkedinUrl)) {
    body.linkedin_url = profile.linkedinUrl;
  }
  if (profile.firstName) body.first_name = profile.firstName;
  if (profile.lastName) body.last_name = profile.lastName;
  if (profile.fullName) body.name = profile.fullName;
  if (domain) body.domain = domain;
  if (profile.company) body.organization_name = profile.company;

  const res = await fetch('https://api.apollo.io/api/v1/people/match', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => null) as { error?: string; message?: string } | null;
    throw formatHttpError('Apollo.io', res.status, err?.error || err?.message);
  }

  const payload = await res.json() as {
    person?: {
      email?: string | null;
      email_status?: string | null;
      personal_emails?: string[];
      title?: string | null;
      city?: string | null;
      state?: string | null;
      organization?: { name?: string | null; primary_domain?: string | null };
      phone_numbers?: Array<{ raw_number?: string; sanitized_number?: string }>;
    } | null;
  };
  const person = payload.person;
  const emails: EnrichedEmail[] = [];

  if (person?.email) {
    emails.push({
      address: person.email,
      type: 'work',
      status: person.email_status === 'verified' ? 'verified' : 'likely',
    });
  }
  for (const personal of person?.personal_emails ?? []) {
    if (personal && !emails.some((e) => e.address.toLowerCase() === personal.toLowerCase())) {
      emails.push({ address: personal, type: 'personal', status: 'unverified' });
    }
  }

  const phones = (person?.phone_numbers ?? [])
    .map((p) => p.raw_number || p.sanitized_number)
    .filter((v): v is string => Boolean(v));
  const location = [person?.city, person?.state].filter(Boolean).join(', ');

  return {
    provider: 'apollo',
    isDemo: false,
    emails,
    phones,
    companyDomain: person?.organization?.primary_domain ?? domain,
    companyName: person?.organization?.name ?? (profile.company || undefined),
    jobTitle: person?.title ?? (profile.title || undefined),
    location: location || undefined,
    creditsNote: emails.length ? 'Retrieved from Apollo.io' : 'No email returned by Apollo.io',
    revealedAt: new Date().toISOString(),
  };
}

async function enrichWithPdl(
  profile: DetectedProfile,
  apiKey: string,
): Promise<EnrichmentResult> {
  const params = new URLSearchParams();
  if (profile.linkedinUrl && /linkedin\.com\/in\//i.test(profile.linkedinUrl)) {
    params.set('profile', profile.linkedinUrl.replace(/^https?:\/\/(www\.)?/i, ''));
  } else {
    if (profile.firstName && profile.lastName) {
      params.set('first_name', profile.firstName);
      params.set('last_name', profile.lastName);
    } else if (profile.fullName) {
      params.set('name', profile.fullName);
    }
    if (profile.company) params.set('company', profile.company);
    if (profile.location) params.set('location', profile.location);
  }
  params.set('min_likelihood', '5');

  const res = await fetch(`https://api.peopledatalabs.com/v5/person/enrich?${params.toString()}`, {
    method: 'GET',
    headers: { 'X-Api-Key': apiKey },
  });

  if (!res.ok) {
    const err = await res.json().catch(() => null) as { error?: { message?: string } } | null;
    throw formatHttpError('People Data Labs', res.status, err?.error?.message);
  }

  const payload = await res.json() as {
    likelihood?: number;
    data?: {
      work_email?: string | null;
      personal_emails?: string[];
      emails?: Array<{ address?: string; type?: string }>;
      phone_numbers?: string[];
      job_title?: string | null;
      job_company_name?: string | null;
      job_company_website?: string | null;
      location_name?: string | null;
    };
  };
  const d = payload.data;
  const emails: EnrichedEmail[] = [];
  const seen = new Set<string>();

  const pushEmail = (address: string | null | undefined, type: EnrichedEmail['type']) => {
    if (!address) return;
    const key = address.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    emails.push({
      address,
      type,
      status: (payload.likelihood ?? 0) >= 8 ? 'verified' : 'likely',
      confidence: typeof payload.likelihood === 'number' ? payload.likelihood * 10 : undefined,
    });
  };

  pushEmail(d?.work_email, 'work');
  for (const e of d?.personal_emails ?? []) pushEmail(e, 'personal');
  for (const e of d?.emails ?? []) {
    pushEmail(e.address, e.type === 'current_professional' ? 'work' : 'personal');
  }

  return {
    provider: 'pdl',
    isDemo: false,
    emails,
    phones: (d?.phone_numbers ?? []).filter(Boolean),
    companyDomain: d?.job_company_website ?? inferCompanyDomain(d?.job_company_name ?? profile.company),
    companyName: d?.job_company_name ?? (profile.company || undefined),
    jobTitle: d?.job_title ?? (profile.title || undefined),
    location: d?.location_name ?? (profile.location || undefined),
    creditsNote: emails.length ? 'Retrieved from People Data Labs' : 'No email returned by PDL',
    revealedAt: new Date().toISOString(),
  };
}

export async function enrichProfile(
  profile: DetectedProfile,
  provider: EnrichmentProvider,
  apiKey: string,
  revealPersonalEmails: boolean,
): Promise<EnrichmentResult> {
  if (provider === 'demo') {
    return generateDemoEnrichment(profile);
  }
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new Error(`Add your ${provider.toUpperCase()} API key in Settings (or switch to Demo Mode).`);
  }

  if (provider === 'hunter') {
    return enrichWithHunter(profile, trimmedKey);
  }
  if (provider === 'apollo') {
    return enrichWithApollo(profile, trimmedKey, revealPersonalEmails);
  }
  return enrichWithPdl(profile, trimmedKey);
}

export async function testProviderKey(
  provider: Exclude<EnrichmentProvider, 'demo'>,
  apiKey: string,
): Promise<string> {
  const key = apiKey.trim();
  if (!key) throw new Error('Please enter an API key first.');

  if (provider === 'hunter') {
    const res = await fetch('https://api.hunter.io/v2/account', {
      headers: { 'X-API-KEY': key },
    });
    if (!res.ok) throw formatHttpError('Hunter.io', res.status);
    const json = await res.json() as {
      data?: { calls?: { available?: number }; requests?: { searches?: { available?: number } } };
    };
    const avail = json.data?.requests?.searches?.available ?? json.data?.calls?.available;
    return typeof avail === 'number'
      ? `Connected! ${avail} searches remaining.`
      : 'Connected to Hunter.io successfully.';
  }

  if (provider === 'apollo') {
    const res = await fetch('https://api.apollo.io/api/v1/auth/health', {
      headers: { 'x-api-key': key },
    });
    if (!res.ok) throw formatHttpError('Apollo.io', res.status);
    return 'Apollo.io API key verified.';
  }

  // PDL does not expose a free zero-credit health check; verify key format + avoid burning credits.
  if (key.length < 16) {
    throw new Error('People Data Labs API keys are typically longer than 16 characters.');
  }
  return 'Key format looks valid. PDL verifies keys on your first Reveal (avoids consuming a credit).';
}
