import type {
  JobBoardId,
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
    parts.push('(contract OR C2C OR W2)');
  } else {
    parts.push('("full time" OR "full-time" OR permanent OR FTE)');
  }

  if (prefs.recruiterContactOnly) {
    parts.push('("send resume" OR "share resume" OR "email" OR "DM me" OR "@")');
  }

  if (prefs.workMode !== 'any') {
    parts.push(prefs.workMode);
  }

  const location = prefs.location.trim().replace(/"/g, '');
  if (location) {
    parts.push(prefs.exactPhrase ? `"${location}"` : location);
  }

  const positive = parts.join(' AND ');
  if (prefs.excludeOpenToWork) {
    // Optional single-term NOT (off by default — LinkedIn can return 0 results with some OR chains).
    return `${positive} NOT #opentowork`;
  }
  return positive;
}

export function buildLinkedInPostsUrl(
  roleTitle: string,
  prefs: SearchPreferences,
): string {
  const params = new URLSearchParams();
  params.set('keywords', buildPostsBooleanQuery(roleTitle, prefs));
  params.set('datePosted', '"past-24h"');
  params.set('sortBy', '"date_posted"');
  params.set('origin', 'FACETED_SEARCH');
  const hash =
    prefs.timeFilter === '1h'
      ? '#rs-max-hours=1'
      : prefs.timeFilter === '12h'
        ? '#rs-max-hours=12'
        : '';
  return `https://www.linkedin.com/search/results/content/?${params.toString()}${hash}`;
}

export function buildLinkedInJobsUrl(
  roleTitle: string,
  prefs: SearchPreferences,
): string {
  const params = new URLSearchParams();
  const baseTitle = roleTitle.trim();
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

  const hash =
    prefs.timeFilter === '1h'
      ? '#rs-max-hours=1'
      : prefs.timeFilter === '12h'
        ? '#rs-max-hours=12'
        : '';
  return `https://www.linkedin.com/jobs/search/?${params.toString()}${hash}`;
}

export interface TemplateContext {
  recipientName?: string;
  recipientCompany?: string;
  recipientTitle?: string;
  linkedinUrl?: string;
  sender: SenderProfile;
  targetRole: string;
  locationFallback?: string;
}

export function renderTemplate(
  template: Pick<MessageTemplate, 'subject' | 'body'>,
  context: TemplateContext,
): { subject: string; body: string } {
  const fullName = (context.recipientName ?? '').trim();
  const firstName = fullName.split(/\s+/).filter(Boolean)[0] ?? '';

  const values: Record<string, string> = {
    firstName: firstName || 'there',
    fullName: fullName || 'Candidate Name',
    title: context.recipientTitle?.trim() || 'your current role',
    company: context.recipientCompany?.trim() || 'your team',
    role: context.targetRole.trim() || 'Senior Software Engineer',
    location: context.locationFallback?.trim() || 'Remote / Hybrid',
    linkedinUrl: context.linkedinUrl?.trim() || 'https://www.linkedin.com/in/...',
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

export function buildJobBoardUrl(
  board: JobBoardId,
  roleTitle: string,
  prefs: SearchPreferences,
): string {
  const title = roleTitle.trim();
  const loc = prefs.location.trim();

  if (board === 'indeed') {
    const params = new URLSearchParams();
    params.set('q', title);
    if (loc) params.set('l', loc);
    params.set('fromage', '1');
    params.set('jt', prefs.employmentType === 'contract' ? 'contract' : 'fulltime');
    return `https://www.indeed.com/jobs?${params.toString()}`;
  }

  if (board === 'naukri') {
    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const params = new URLSearchParams();
    params.set('k', title);
    if (loc) params.set('l', loc);
    params.set('jobAge', '1');
    return `https://www.naukri.com/${slug || 'software'}-jobs?${params.toString()}`;
  }

  if (board === 'dice') {
    const params = new URLSearchParams();
    params.set('q', title);
    if (loc) params.set('location', loc);
    params.set('filters.postedDate', 'ONE');
    params.set(
      'filters.employmentType',
      prefs.employmentType === 'contract' ? 'CONTRACTS' : 'FULLTIME',
    );
    return `https://www.dice.com/jobs?${params.toString()}`;
  }

  // Wellfound (startup jobs)
  const params = new URLSearchParams();
  params.set('q', title);
  return `https://wellfound.com/jobs?${params.toString()}`;
}

export function timeFilterToMaxHours(time: TimeFilter): number | null {
  if (time === '1h') return 1;
  if (time === '12h') return 12;
  return null;
}

export function openUrlInNewTab(
  url: string,
  active = true,
  maxHours?: number | null,
): void {
  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage && chrome.tabs?.create) {
    chrome.runtime.sendMessage(
      {
        type: 'OPEN_FILTERED_TAB',
        url,
        active,
        maxHours: maxHours ?? null,
      },
      (res) => {
        if (chrome.runtime.lastError || !res?.ok) {
          chrome.tabs.create({ url, active });
        }
      },
    );
    return;
  }
  if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
    chrome.tabs.create({ url, active });
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function openMultipleUrls(
  urls: string[],
  maxHours?: number | null,
): boolean {
  const isExt = typeof chrome !== 'undefined' && Boolean(chrome.tabs?.create);
  urls.forEach((url, index) => {
    openUrlInNewTab(url, index === 0, maxHours);
  });
  return isExt;
}
