import { inferCompanyDomain, splitFullName } from './lib/linkedin';
import type {
  ContentDetectRequest,
  DetectedProfile,
  PageDetectionResponse,
} from './lib/types';

// Reads only visibly rendered profile/card text from the user's open LinkedIn tab on request.
// Does not auto-scroll, paginate, click buttons, or access private APIs.

function cleanText(raw: string | null | undefined): string {
  return (raw ?? '')
    .replace(/\s+/g, ' ')
    .replace(/View .+?['’]s profile/gi, '')
    .trim();
}

function normalizeProfileUrl(href: string): string {
  try {
    const u = new URL(href, window.location.origin);
    const match = u.pathname.match(/^(\/in\/[^/]+)/i);
    return match ? `https://www.linkedin.com${match[1]}` : u.href.split('?')[0];
  } catch {
    return href.split('?')[0];
  }
}

function extractCompanyFromHeadline(title: string): string {
  const atMatch = title.match(/\b(?:at|@)\s+([^|•·,\-()]{2,50})/i);
  if (atMatch) return cleanText(atMatch[1]);
  return '';
}

function isLikelyPersonName(text: string): boolean {
  const trimmed = cleanText(text);
  if (trimmed.length < 2 || trimmed.length > 72) return false;
  if (/linkedin member|mutual connection|followers|connect|message|follow/i.test(trimmed)) {
    return false;
  }
  return /[a-zA-Z]/.test(trimmed);
}

function extractProfilePage(): DetectedProfile[] {
  const heading =
    document.querySelector('main h1') ??
    document.querySelector('h1.text-heading-xlarge') ??
    document.querySelector('h1');

  const rawName = cleanText(heading?.textContent);
  const fullName = rawName || cleanText(document.title.split('|')[0].replace(/^\(\d+\)\s*/, ''));
  if (!fullName || !isLikelyPersonName(fullName)) return [];

  const cardRoot = heading?.closest('section') ?? document.querySelector('main') ?? document.body;

  const titleEl =
    cardRoot.querySelector('.text-body-medium.break-words') ??
    cardRoot.querySelector('[data-generated-suggestion-target]') ??
    document.querySelector('.pv-text-details__left-panel .text-body-medium');
  const title = cleanText(titleEl?.textContent);

  const locationEl =
    cardRoot.querySelector('.text-body-small.inline.t-black--light.break-words') ??
    cardRoot.querySelector('span.text-body-small.inline');
  const location = cleanText(locationEl?.textContent);

  // Check current experience section or top-card right-panel company button.
  const companyBtn =
    cardRoot.querySelector('button[aria-label^="Current company:"]') ??
    cardRoot.querySelector('div[aria-label^="Current company"]');
  let company = '';
  if (companyBtn) {
    const label = companyBtn.getAttribute('aria-label') ?? '';
    company = cleanText(label.replace(/^Current company:\s*/i, '').replace(/\. Click.*$/i, ''));
  }
  if (!company) {
    const expCompanyEl = document.querySelector(
      '#experience ~ div li .t-14.t-normal span[aria-hidden="true"]',
    );
    const expText = cleanText(expCompanyEl?.textContent);
    if (expText) company = expText.split('·')[0].trim();
  }
  if (!company) {
    company = extractCompanyFromHeadline(title);
  }

  const avatarEl = document.querySelector<HTMLImageElement>(
    'main img.pv-top-card-profile-picture__image--show, main img[title="' + fullName.replace(/"/g, '') + '"]',
  );
  const avatarUrl =
    avatarEl?.src && avatarEl.src.startsWith('https://') && !avatarEl.src.includes('data:')
      ? avatarEl.src
      : undefined;

  const linkedinUrl = normalizeProfileUrl(window.location.href);
  const { firstName, lastName, initials } = splitFullName(fullName);

  return [
    {
      id: linkedinUrl,
      fullName,
      firstName,
      lastName,
      title,
      company,
      companyDomain: inferCompanyDomain(company),
      location,
      linkedinUrl,
      avatarUrl,
      avatarInitials: initials,
    },
  ];
}

function extractSearchResults(): DetectedProfile[] {
  const seen = new Set<string>();
  const profiles: DetectedProfile[] = [];

  // LinkedIn periodically changes class names, so anchor on real /in/ result links inside cards.
  const containers = Array.from(
    document.querySelectorAll<HTMLElement>(
      'li.reusable-search__result-container, div[data-chameleon-result-urn], div[data-view-name="search-entity-result-universal-template"], main ul > li',
    ),
  );

  for (const container of containers) {
    if (profiles.length >= 25) break;
    const anchor = container.querySelector<HTMLAnchorElement>('a[href*="/in/"]');
    if (!anchor) continue;

    const linkedinUrl = normalizeProfileUrl(anchor.href);
    if (seen.has(linkedinUrl) || !/\/in\/[^/]+/i.test(linkedinUrl)) continue;

    // Prefer the visible aria-hidden name span (skips duplicate screen-reader copy).
    const hiddenNameSpan = anchor.querySelector('span[aria-hidden="true"]');
    const candidateName = cleanText(hiddenNameSpan?.textContent || anchor.textContent);
    if (!isLikelyPersonName(candidateName)) continue;

    const primarySubtitle = container.querySelector(
      '.entity-result__primary-subtitle, div.t-14.t-black.t-normal',
    );
    const secondarySubtitle = container.querySelector(
      '.entity-result__secondary-subtitle, div.t-14.t-normal:not(.t-black)',
    );

    let title = cleanText(primarySubtitle?.textContent);
    let location = cleanText(secondarySubtitle?.textContent);

    // Fallback: parse sibling text lines cleanly if LinkedIn class names differ.
    if (!title) {
      const lines = (container.innerText || '')
        .split('\n')
        .map((l) => l.trim())
        .filter(
          (l) =>
            l.length > 2 &&
            l !== candidateName &&
            !/^(•?\s*\d+(st|nd|rd|th)|connect|message|follow|mutual|shared)/i.test(l),
        );
      title = lines[0] ?? '';
      if (!location) location = lines[1] ?? '';
    }

    // Avoid duplicating title as location.
    if (location && location === title) location = '';
    if (location && /followers|connections/i.test(location)) location = '';

    const company = extractCompanyFromHeadline(title);
    const img = container.querySelector<HTMLImageElement>('img');
    const avatarUrl =
      img?.src && img.src.startsWith('https://') && !img.src.includes('ghost')
        ? img.src
        : undefined;

    seen.add(linkedinUrl);
    const { firstName, lastName, initials } = splitFullName(candidateName);

    profiles.push({
      id: linkedinUrl,
      fullName: candidateName,
      firstName,
      lastName,
      title,
      company,
      companyDomain: inferCompanyDomain(company),
      location,
      linkedinUrl,
      avatarUrl,
      avatarInitials: initials,
    });
  }

  return profiles;
}

function detectCurrentPage(): PageDetectionResponse {
  const url = window.location.href;
  const pathname = window.location.pathname;
  const detectedAt = new Date().toISOString();

  if (/^\/in\/[^/]+/i.test(pathname)) {
    const profiles = extractProfilePage();
    return {
      pageKind: profiles.length ? 'profile' : 'unsupported',
      url,
      pageTitle: document.title,
      profiles,
      detectedAt,
      message: profiles.length
        ? undefined
        : 'Profile header was not detected yet. Wait for the page to finish loading and click Refresh.',
    };
  }

  if (
    /^\/search\/results\/(people|all)/i.test(pathname) ||
    /^\/sales\/search\/people/i.test(pathname)
  ) {
    const profiles = extractSearchResults();
    return {
      pageKind: 'search',
      url,
      pageTitle: document.title,
      profiles,
      detectedAt,
      message: profiles.length
        ? undefined
        : 'No visible LinkedIn profile cards were found yet. Scroll slightly or wait for results to load, then refresh.',
    };
  }

  return {
    pageKind: 'unsupported',
    url,
    pageTitle: document.title,
    profiles: [],
    detectedAt,
  };
}

chrome.runtime.onMessage.addListener(
  (
    message: ContentDetectRequest,
    _sender,
    sendResponse: (response: PageDetectionResponse) => void,
  ) => {
    if (message?.type === 'DETECT_LINKEDIN_PAGE') {
      sendResponse(detectCurrentPage());
      return true;
    }
    return false;
  },
);
