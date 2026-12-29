// Lightweight client-side filter for LinkedIn Posts & Jobs tabs opened via RoleScout.
// Purely hides already-rendered older cards visually — makes zero network requests and reads no private data.
//
// How it stays active even when LinkedIn redirects (/jobs/search/ -> /jobs/search-results/)
// or strips URL #hash fragments via history.replaceState:
//   1. Runs at document_start to capture #rs-max-hours=<N> before LinkedIn's SPA router strips it.
//   2. Persists the captured value in tab-scoped sessionStorage (for direct URLs & redirects).
//   3. Also queries background.ts (chrome.storage.session keyed by sender.tab.id) for tabs
//      opened via the RoleScout popup/sidepanel (survives server-side 302 redirects too).

(() => {
  const PILL_ID = 'rolescout-time-filter-pill';
  const SESSION_KEY = 'rolescout:max-hours';
  const SESSION_TTL_MS = 30 * 60 * 1000; // 30 min safety expiry

  let activeMaxHours: number | null = null;
  let started = false;
  let disabled = false;
  let observer: MutationObserver | null = null;
  let timer: number | null = null;
  let pillEl: HTMLDivElement | null = null;
  let pillLabelEl: HTMLSpanElement | null = null;
  let lastPillText = '';

  function isValidHours(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value) && value > 0 && value < 24;
  }

  function readHashMaxHours(): number | null {
    const match = window.location.hash.match(/rs-max-hours=(\d+)/i);
    if (!match) return null;
    const n = Number(match[1]);
    return isValidHours(n) ? n : null;
  }

  function saveSessionMaxHours(maxHours: number): void {
    try {
      sessionStorage.setItem(
        SESSION_KEY,
        JSON.stringify({ maxHours, savedAt: Date.now() }),
      );
    } catch {
      // sessionStorage may be unavailable in restricted contexts
    }
  }

  function readSessionMaxHours(): number | null {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { maxHours?: unknown; savedAt?: unknown };
      if (
        typeof parsed.savedAt === 'number' &&
        Date.now() - parsed.savedAt > SESSION_TTL_MS
      ) {
        sessionStorage.removeItem(SESSION_KEY);
        return null;
      }
      return isValidHours(parsed.maxHours) ? parsed.maxHours : null;
    } catch {
      return null;
    }
  }

  function clearSessionMaxHours(): void {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
  }

  // Capture #rs-max-hours immediately at document_start before LinkedIn strips it.
  const initialHashHours = readHashMaxHours();
  if (initialHashHours !== null) {
    saveSessionMaxHours(initialHashHours);
    activeMaxHours = initialHashHours;
  } else {
    activeMaxHours = readSessionMaxHours();
  }

  /**
   * Parses visible LinkedIn relative age strings into hours (returns null if no age found).
   * Examples:
   * - Posts: "now", "5m", "42m", "1h", "2h", "3h", "1d", "2w"
   * - Jobs:  "Posted 42 minutes ago", "1 hour ago", "2 hours ago", "22 hours ago", "1 day ago"
   */
  function parseAgeInHours(text: string): number | null {
    const cleaned = text.replace(/\s+/g, ' ').trim();
    if (!cleaned) return null;

    if (/^(just now|now)\b/i.test(cleaned)) return 0;

    // Jobs-style: "Posted 2 hours ago" / "42 minutes ago" / "1 day ago"
    const agoMatch = cleaned.match(
      /\b(\d+)\s*(second|sec|minute|min|hour|hr|day|week|wk|month|mo)s?\s+ago\b/i,
    );
    if (agoMatch) {
      const n = Number(agoMatch[1]);
      const unit = agoMatch[2].toLowerCase();
      if (unit.startsWith('s') || (unit.startsWith('m') && !unit.startsWith('mo'))) {
        return n / 60;
      }
      if (unit.startsWith('h')) return n;
      if (unit.startsWith('d')) return n * 24;
      if (unit.startsWith('w')) return n * 168;
      return n * 720;
    }

    // Posts-style compact age token: "5m •", "2h •", "1d"
    const compactMatch = cleaned.match(/^(\d+)\s*(s|m|h|d|w|mo|yr)\b/i);
    if (compactMatch) {
      const n = Number(compactMatch[1]);
      const unit = compactMatch[2].toLowerCase();
      if (unit === 's') return n / 3600;
      if (unit === 'm') return n / 60;
      if (unit === 'h') return n;
      if (unit === 'd') return n * 24;
      if (unit === 'w') return n * 168;
      if (unit === 'mo') return n * 720;
      if (unit === 'yr') return n * 8760;
    }

    return null;
  }

  function isPostsPage(): boolean {
    return /^\/search\/results\/content/i.test(window.location.pathname);
  }

  function isJobsPage(): boolean {
    return /^\/jobs\/search/i.test(window.location.pathname);
  }

  function getPostCardAgeHours(card: HTMLElement): number | null {
    const subDesc = card.querySelector<HTMLElement>(
      '.update-components-actor__sub-description, .feed-shared-actor__sub-description',
    );
    if (subDesc) {
      const spans = Array.from(subDesc.querySelectorAll<HTMLElement>('span[aria-hidden="true"], span'));
      for (const s of spans) {
        const parsed = parseAgeInHours(s.textContent ?? '');
        if (parsed !== null) return parsed;
      }
      const fallback = parseAgeInHours(subDesc.textContent ?? '');
      if (fallback !== null) return fallback;
    }

    // Fallback: inspect short lines near the top of the card (handles SDUI class changes).
    const lines = (card.innerText || '').split('\n').slice(0, 12);
    for (const line of lines) {
      const stripped = line.replace(/[•·]/g, ' ').trim();
      if (stripped.length <= 18) {
        const parsed = parseAgeInHours(stripped);
        if (parsed !== null) return parsed;
      }
    }
    return null;
  }

  function getJobCardAgeHours(card: HTMLElement): number | null {
    const timeEl = card.querySelector<HTMLElement>(
      'time, .job-card-container__footer-item, [class*="listed-time"]',
    );
    if (timeEl) {
      const parsed = parseAgeInHours(timeEl.textContent ?? '');
      if (parsed !== null) return parsed;
    }
    const text = (card.innerText || '').slice(0, 500);
    return parseAgeInHours(text);
  }

  function deduplicateTopLevel(nodes: HTMLElement[]): HTMLElement[] {
    return nodes.filter((el) => !nodes.some((other) => other !== el && other.contains(el)));
  }

  /**
   * Fallback for LinkedIn's newer SDUI Jobs UI (/jobs/search-results/),
   * which doesn't always use legacy scaffold-layout__list-item / data-job-id classes.
   */
  function collectJobCardsFallback(): HTMLElement[] {
    const main = document.querySelector<HTMLElement>('main') ?? document.body;
    const candidates = new Set<HTMLElement>();
    const timeOrAgoEls = Array.from(
      main.querySelectorAll<HTMLElement>('time, span, div, p'),
    );

    for (const el of timeOrAgoEls) {
      if (el.children.length > 0) continue;
      const text = (el.textContent ?? '').trim();
      if (text.length > 40) continue;
      if (parseAgeInHours(text) === null) continue;
      if (!/\bago\b/i.test(text) && !/^(just now|now)\b/i.test(text)) continue;

      const card = el.closest<HTMLElement>(
        'li, [role="listitem"], [data-job-id], [data-occludable-job-id], [data-view-name*="job-card"]',
      );
      if (!card) continue;

      // Skip the right-side job details pane (it usually contains the full description).
      if ((card.innerText || '').length > 900) continue;
      if (card.closest('.jobs-search__job-details, .jobs-details, [data-view-name*="job-details"]')) {
        continue;
      }
      candidates.add(card);
    }

    return deduplicateTopLevel(Array.from(candidates));
  }

  function collectCards(): HTMLElement[] {
    if (isPostsPage()) {
      const nodes = Array.from(
        document.querySelectorAll<HTMLElement>(
          'main div.feed-shared-update-v2, main ul > li.artdeco-card, main [role="listitem"], main [data-urn^="urn:li:activity:"]',
        ),
      );
      return deduplicateTopLevel(nodes);
    }

    if (isJobsPage()) {
      const classic = Array.from(
        document.querySelectorAll<HTMLElement>(
          'li.scaffold-layout__list-item, li.jobs-search-results__list-item, div[data-job-id], li[data-occludable-job-id]',
        ),
      );
      const filteredClassic = deduplicateTopLevel(classic).filter(
        (el) => !el.closest('.jobs-search__job-details, .jobs-details'),
      );
      if (filteredClassic.length > 0) return filteredClassic;
      return collectJobCardsFallback();
    }

    return [];
  }

  function ensurePill(): void {
    if (disabled || !document.body) {
      pillEl?.remove();
      pillEl = null;
      pillLabelEl = null;
      return;
    }

    if (pillEl && document.body.contains(pillEl)) return;

    const existing = document.getElementById(PILL_ID);
    if (existing) existing.remove();

    const pill = document.createElement('div');
    pill.id = PILL_ID;
    pill.style.cssText = [
      'position:fixed',
      'bottom:18px',
      'left:50%',
      'transform:translateX(-50%)',
      'z-index:2147483647',
      'display:flex',
      'align-items:center',
      'gap:10px',
      'padding:8px 14px',
      'border-radius:999px',
      'background:#0f172a',
      'color:#f8fafc',
      'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
      'font-size:12.5px',
      'font-weight:600',
      'box-shadow:0 10px 28px rgba(15,23,42,0.35)',
      'border:1px solid rgba(148,163,184,0.3)',
    ].join(';');

    const label = document.createElement('span');

    const showAllBtn = document.createElement('button');
    showAllBtn.type = 'button';
    showAllBtn.textContent = 'Show all';
    showAllBtn.style.cssText = [
      'border:none',
      'background:#2563eb',
      'color:#ffffff',
      'border-radius:999px',
      'padding:4px 10px',
      'font-size:11.5px',
      'font-weight:700',
      'cursor:pointer',
    ].join(';');
    showAllBtn.addEventListener('click', () => {
      disabled = true;
      activeMaxHours = null;
      clearSessionMaxHours();
      observer?.disconnect();
      observer = null;
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
      document.querySelectorAll<HTMLElement>('[data-rs-hidden="1"]').forEach((el) => {
        el.style.removeProperty('display');
        delete el.dataset.rsHidden;
      });
      pill.remove();
      pillEl = null;
      pillLabelEl = null;
      lastPillText = '';

      if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
        try {
          chrome.runtime.sendMessage({ type: 'CLEAR_TAB_FILTER' }, () => {
            void chrome.runtime.lastError;
          });
        } catch {
          // ignore
        }
      }
    });

    pill.append(label, showAllBtn);
    document.body.appendChild(pill);
    pillEl = pill;
    pillLabelEl = label;
    lastPillText = '';
  }

  function updatePill(totalCards: number, hiddenCount: number): void {
    if (disabled || activeMaxHours === null) {
      pillEl?.remove();
      pillEl = null;
      pillLabelEl = null;
      return;
    }

    ensurePill();
    if (!pillLabelEl) return;

    let nextText: string;
    if (totalCards > 0 && hiddenCount === totalCards) {
      nextText = `RoleScout: No ≤ ${activeMaxHours}h results here (${hiddenCount} older hidden)`;
    } else if (hiddenCount > 0) {
      nextText = `RoleScout: ≤ ${activeMaxHours}h only (${hiddenCount} older hidden)`;
    } else {
      nextText = `RoleScout: ≤ ${activeMaxHours}h filter active`;
    }

    if (nextText !== lastPillText) {
      pillLabelEl.textContent = nextText;
      lastPillText = nextText;
    }
  }

  function applyFilter(): void {
    if (disabled || activeMaxHours === null || !document.body) return;
    if (!isPostsPage() && !isJobsPage()) return;

    const cards = collectCards();
    let hiddenCount = 0;

    for (const card of cards) {
      const ageHours = isPostsPage()
        ? getPostCardAgeHours(card)
        : getJobCardAgeHours(card);

      if (ageHours !== null && ageHours > activeMaxHours) {
        if (card.dataset.rsHidden !== '1') {
          card.dataset.rsHidden = '1';
          card.style.display = 'none';
        }
        hiddenCount += 1;
      } else if (card.dataset.rsHidden === '1') {
        card.style.removeProperty('display');
        delete card.dataset.rsHidden;
      }
    }

    updatePill(cards.length, hiddenCount);
  }

  function scheduleApply(): void {
    if (disabled || timer !== null || activeMaxHours === null) return;
    timer = window.setTimeout(() => {
      timer = null;
      applyFilter();
    }, 250);
  }

  function mutationTouchesOnlyPill(mutations: MutationRecord[]): boolean {
    if (!pillEl) return false;
    return mutations.every((m) => pillEl!.contains(m.target));
  }

  function startFiltering(maxHours: number): void {
    if (disabled || !isValidHours(maxHours)) return;
    activeMaxHours = maxHours;

    const boot = () => {
      if (disabled || activeMaxHours === null || !document.body) return;
      applyFilter();

      if (!started) {
        started = true;
        observer = new MutationObserver((mutations) => {
          if (mutationTouchesOnlyPill(mutations)) return;
          scheduleApply();
        });
        observer.observe(document.body, { childList: true, subtree: true });

        // Extra gentle passes for LinkedIn's async hydration after navigation
        window.setTimeout(applyFilter, 600);
        window.setTimeout(applyFilter, 1800);
      }
    };

    if (document.body) {
      boot();
    } else {
      document.addEventListener('DOMContentLoaded', boot, { once: true });
    }
  }

  // Listen for SPA hash updates (e.g. navigating between RoleScout searches in the same tab)
  window.addEventListener('hashchange', () => {
    const h = readHashMaxHours();
    if (h !== null) {
      disabled = false;
      saveSessionMaxHours(h);
      startFiltering(h);
    }
  });

  if (activeMaxHours !== null) {
    startFiltering(activeMaxHours);
  }

  // Authoritative lookup from background.ts (handles server-side redirects that strip #hash).
  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    try {
      chrome.runtime.sendMessage({ type: 'GET_TAB_FILTER' }, (res) => {
        if (chrome.runtime.lastError) return;
        const bgHours = (res?.data as { maxHours?: number | null } | undefined)?.maxHours;
        if (isValidHours(bgHours) && !disabled) {
          saveSessionMaxHours(bgHours);
          startFiltering(bgHours);
        }
      });
    } catch {
      // ignore
    }
  }
})();
