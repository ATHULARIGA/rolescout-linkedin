import type {
  DetectedProfile,
  MessageTemplate,
  SearchPreferences,
  SenderProfile,
  TimeFilter,
  WorkMode,
} from './types';

const TIME_TO_JOB_TPR: Record<TimeFilter, string> = {
  '1h': 'r3600',
  '12h': 'r43200',
  '24h': 'r86400',
};

const WORK_MODE_TO_FWT: Record<Exclude<WorkMode, 'any'>, string> = {
  onsite: '1',
  remote: '2',
  hybrid: '3',
};

export function getTimeFilterLabel(time: TimeFilter): string {
  if (time === '1h') return 'Last Hour';
  if (time === '12h') return 'Last 12 Hours';
  return 'Last 24 Hours';
}

export function buildPostsBooleanQuery(
  roleTitle: string,
  prefs: SearchPreferences,
): string {
  const cleanTitle = roleTitle.trim().replace(/"/g, '');
  const titleTerm = prefs.exactPhrase ? `"${cleanTitle}"` : cleanTitle;
  const parts: string[] = [titleTerm];

  if (prefs.strictHiringPosts) {
    parts.push('(hiring OR "looking for" OR urgent OR requirement OR opening)');
  }

  if (prefs.employmentType === 'contract') {
    parts.push('(contract OR C2C OR W2 OR 1099 OR freelance)');
  } else {
    parts.push('("full time" OR "full-time" OR permanent OR FTE)');
  }

  if (prefs.workMode !== 'any') {
    parts.push(prefs.workMode);
  }

  const location = prefs.location.trim().replace(/"/g, '');
  if (location) {
    parts.push(prefs.exactPhrase ? `"${location}"` : location);
  }

  return parts.join(' AND ');
}

export function buildLinkedInPostsUrl(
  roleTitle: string,
  prefs: SearchPreferences,
): string {
  const params = new URLSearchParams();
  params.set('keywords', buildPostsBooleanQuery(roleTitle, prefs));
  // LinkedIn Content Search officially accepts "past-24h" as the finest preset window;
  // combining it with sortBy="date_posted" surfaces Last Hour / Last 12h posts first.
  params.set('datePosted', '"past-24h"');
  params.set('sortBy', '"date_posted"');
  params.set('origin', 'FACETED_SEARCH');
  return `https://www.linkedin.com/search/results/content/?${params.toString()}`;
}

export function buildLinkedInJobsUrl(
  roleTitle: string,
  prefs: SearchPreferences,
): string {
  const params = new URLSearchParams();
  const baseTitle = roleTitle.trim();
  // LinkedIn's AI Job Search redirect (/jobs/search-results/) can drop f_JT=C,
  // so appending "contract" when enabled keeps contract listings prioritized.
  const keywords =
    prefs.employmentType === 'contract' &&
    prefs.includeContractKeyword &&
    !/\bcontract\b/i.test(baseTitle)
      ? `${baseTitle} contract`
      : baseTitle;
  params.set('keywords', keywords);
  params.set('f_JT', prefs.employmentType === 'contract' ? 'C' : 'F');
  params.set('f_TPR', TIME_TO_JOB_TPR[prefs.timeFilter]);
  params.set('sortBy', 'DD');

  if (prefs.workMode !== 'any') {
    params.set('f_WT', WORK_MODE_TO_FWT[prefs.workMode]);
  }

  const location = prefs.location.trim();
  if (location) {
    params.set('location', location);
  }

  return `https://www.linkedin.com/jobs/search/?${params.toString()}`;
}

export function buildLinkedInPeopleSearchUrl(keywords: string): string {
  const params = new URLSearchParams();
  params.set('keywords', keywords.trim() || 'Java Developer');
  params.set('origin', 'GLOBAL_SEARCH_HEADER');
  return `https://www.linkedin.com/search/results/people/?${params.toString()}`;
}

export function extractLinkedInHandle(url: string): string | null {
  const match = url.match(/linkedin\.com\/in\/([^/?#]+)/i);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]).replace(/\/+$/, '');
  } catch {
    return match[1];
  }
}

export function inferCompanyDomain(company: string): string | undefined {
  const cleaned = company
    .toLowerCase()
    .replace(
      /\b(inc|llc|ltd|corp|corporation|company|co|group|technologies|technology|systems|solutions|services|labs|software|global|pvt|limited)\b\.?/g,
      '',
    )
    .replace(/[^a-z0-9]/g, '');
  if (cleaned.length < 2) return undefined;
  return `${cleaned}.com`;
}

export function splitFullName(fullName: string): {
  firstName: string;
  lastName: string;
  initials: string;
} {
  const cleaned = fullName.replace(/\s+/g, ' ').trim();
  const tokens = cleaned
    .split(' ')
    .filter((t) => t && !/^[|•\-]+$/.test(t));
  const firstName = tokens[0] ?? '';
  const lastName = tokens.length > 1 ? tokens[tokens.length - 1] : '';
  const initials = `${firstName[0] ?? '?'}${lastName[0] ?? ''}`.toUpperCase();
  return { firstName, lastName, initials };
}

export function renderTemplate(
  template: Pick<MessageTemplate, 'subject' | 'body'>,
  context: {
    profile?: DetectedProfile | null;
    sender: SenderProfile;
    targetRole: string;
    locationFallback?: string;
  },
): { subject: string; body: string } {
  const p = context.profile;
  const values: Record<string, string> = {
    firstName: p?.firstName || 'there',
    fullName: p?.fullName || 'Candidate Name',
    title: p?.title || 'your current role',
    company: p?.company || 'your team',
    role: context.targetRole.trim() || 'Senior Software Engineer',
    location: p?.location || context.locationFallback?.trim() || 'Remote / Hybrid',
    linkedinUrl: p?.linkedinUrl || 'https://www.linkedin.com/in/...',
    senderName: context.sender.name.trim() || '[Your Name]',
    senderContact: context.sender.contact.trim() || '[Your Email / Phone]',
  };

  const replaceVars = (input: string): string =>
    input.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key: string) =>
      Object.prototype.hasOwnProperty.call(values, key) ? values[key] : match,
    );

  return {
    subject: template.subject ? replaceVars(template.subject) : '',
    body: replaceVars(template.body),
  };
}

export function openUrlInNewTab(url: string): void {
  if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
    chrome.tabs.create({ url });
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function suggestNameFromLinkedInUrl(url: string): string {
  const handle = extractLinkedInHandle(url);
  if (!handle) return '';
  const parts = handle
    .split('-')
    .filter((p) => p && !/^[a-f0-9]{5,}$/i.test(p) && !/^\d+$/.test(p));
  if (!parts.length) return '';
  return parts
    .slice(0, 3)
    .map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

export function buildManualProfile(input: {
  linkedinUrl?: string;
  fullName?: string;
  company?: string;
  companyDomain?: string;
  title?: string;
  location?: string;
}): DetectedProfile | null {
  const linkedinUrl = (input.linkedinUrl ?? '').trim();
  const normalizedUrl = linkedinUrl
    ? /^https?:\/\//i.test(linkedinUrl)
      ? linkedinUrl
      : `https://${linkedinUrl}`
    : '';
  const rawName =
    (input.fullName ?? '').trim() || suggestNameFromLinkedInUrl(normalizedUrl);
  if (!rawName && !normalizedUrl) return null;

  const fullName = rawName || 'LinkedIn Contact';
  const company = (input.company ?? '').trim();
  const companyDomain =
    (input.companyDomain ?? '').trim() || inferCompanyDomain(company);
  const { firstName, lastName, initials } = splitFullName(fullName);
  const idBase = normalizedUrl || `${fullName.toLowerCase()}|${company.toLowerCase()}`;

  return {
    id: `manual:${idBase}`,
    fullName,
    firstName,
    lastName,
    title: (input.title ?? '').trim(),
    company,
    companyDomain,
    location: (input.location ?? '').trim(),
    linkedinUrl:
      normalizedUrl ||
      buildLinkedInPeopleSearchUrl([fullName, company].filter(Boolean).join(' ')),
    avatarInitials: initials,
  };
}

export function parseBulkProfileLines(rawText: string): DetectedProfile[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const results: DetectedProfile[] = [];
  const seen = new Set<string>();

  for (const line of lines.slice(0, 50)) {
    const parts = line.split(/[,\t|]/).map((p) => p.trim());
    let linkedinUrl = '';
    const nonUrlParts: string[] = [];

    for (const part of parts) {
      if (/linkedin\.com\/in\//i.test(part)) {
        linkedinUrl = part;
      } else if (part) {
        nonUrlParts.push(part);
      }
    }

    const fullName = nonUrlParts[0] ?? '';
    const company = nonUrlParts[1] ?? '';
    const title = nonUrlParts[2] ?? '';
    const profile = buildManualProfile({ linkedinUrl, fullName, company, title });
    if (!profile || seen.has(profile.id)) continue;
    seen.add(profile.id);
    results.push(profile);
  }

  return results;
}
