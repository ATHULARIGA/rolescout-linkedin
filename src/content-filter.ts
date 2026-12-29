// Lightweight client-side filter for LinkedIn Posts & Jobs tabs opened via RoleScout.
// Activates ONLY when URL hash includes #rs-max-hours=<N> (e.g. #rs-max-hours=1 or #rs-max-hours=12).
// Purely hides already-rendered older cards visually — makes zero network requests and reads no private data.

(() => {
  const match = window.location.hash.match(/rs-max-hours=(\d+)/i);
  if (!match) return;

  const maxHours = Number(match[1]);
  if (!Number.isFinite(maxHours) || maxHours <= 0 || maxHours >= 24) return;

  const PILL_ID = 'rolescout-time-filter-pill';
  let disabled = false;
  let hiddenCount = 0;
  let observer: MutationObserver | null = null;
  let timer: number | null = null;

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
      if (unit.startsWith('s') || unit.startsWith('m')) return unit.startsWith('mo') ? n * 720 : n / 60;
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
    // Primary selector for LinkedIn Posts header timestamp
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
      if (stripped.length <= 16) {
        const parsed = parseAgeInHours(stripped);
        if (parsed !== null) return parsed;
      }
    }
    return null;
  }

  function getJobCardAgeHours(card: HTMLElement): number | null {
    const timeEl = card.querySelector<HTMLElement>('time, .job-card-container__footer-item');
    if (timeEl) {
      const parsed = parseAgeInHours(timeEl.textContent ?? '');
      if (parsed !== null) return parsed;
    }
    const text = (card.innerText || '').slice(0, 400);
    return parseAgeInHours(text);
  }

  function collectCards(): HTMLElement[] {
    if (isPostsPage()) {
      const nodes = Array.from(
        document.querySelectorAll<HTMLElement>(
          'main div.feed-shared-update-v2, main ul > li.artdeco-card, main [role="listitem"], main [data-urn^="urn:li:activity:"]',
        ),
      );
      // Avoid double-counting nested matching containers.
      return nodes.filter((el) => !nodes.some((other) => other !== el && other.contains(el)));
    }
    if (isJobsPage()) {
      return Array.from(
        document.querySelectorAll<HTMLElement>(
          'li.scaffold-layout__list-item, li.jobs-search-results__list-item, div[data-job-id], li[data-occludable-job-id]',
        ),
      );
    }
    return [];
  }

  function renderPill(): void {
    let pill = document.getElementById(PILL_ID);
    if (disabled) {
      pill?.remove();
      return;
    }
    if (!pill) {
      pill = document.createElement('div');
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
      document.body.appendChild(pill);
    }

    pill.innerHTML = '';

    const label = document.createElement('span');
    label.textContent =
      hiddenCount > 0
        ? `RoleScout: ≤ ${maxHours}h only (${hiddenCount} older hidden)`
        : `RoleScout: ≤ ${maxHours}h filter active`;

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
      observer?.disconnect();
      document.querySelectorAll<HTMLElement>('[data-rs-hidden="1"]').forEach((el) => {
        el.style.removeProperty('display');
        delete el.dataset.rsHidden;
      });
      renderPill();
    });

    pill.append(label, showAllBtn);
  }

  function applyFilter(): void {
    if (disabled) return;
    const cards = collectCards();
    let count = 0;

    for (const card of cards) {
      const ageHours = isPostsPage()
        ? getPostCardAgeHours(card)
        : getJobCardAgeHours(card);

      if (ageHours !== null && ageHours > maxHours) {
        if (card.dataset.rsHidden !== '1') {
          card.dataset.rsHidden = '1';
          card.style.display = 'none';
        }
        count += 1;
      } else if (card.dataset.rsHidden === '1') {
        card.style.removeProperty('display');
        delete card.dataset.rsHidden;
      }
    }

    hiddenCount = count;
    renderPill();
  }

  function scheduleApply(): void {
    if (disabled || timer !== null) return;
    timer = window.setTimeout(() => {
      timer = null;
      applyFilter();
    }, 250);
  }

  // Initial pass + observer for LinkedIn's infinite scroll / SPA hydration
  applyFilter();
  observer = new MutationObserver(scheduleApply);
  observer.observe(document.body, { childList: true, subtree: true });
})();
