import type {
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

export function openUrlInNewTab(url: string): void {
  if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
    chrome.tabs.create({ url });
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}
