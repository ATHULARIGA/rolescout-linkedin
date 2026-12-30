// Lightweight zero-flash client-side filter for LinkedIn Posts & Jobs tabs opened via RoleScout.
// Purely hides already-rendered older cards visually — makes zero network requests and reads no private data.
//
// Design goals (smooth, zero-flicker, never changes in front of the user):
//   1. Runs at document_start to capture #rs-max-hours=<N> before LinkedIn strips it.
//   2. Also queries background.ts (chrome.storage.session keyed by sender.tab.id) for extension launches.
//   3. Applies a brief anti-flash CSS cloak (max 1.2s) on the results list while LinkedIn renders its
//      initial batch, filters synchronously, and ONLY THEN reveals the already-filtered ≤ Xh results.
//   4. Processes newly added cards synchronously inside MutationObserver (microtask, BEFORE paint)
//      so older cards never flash in and then disappear during scroll or SPA updates.
//   5. Uses a CSS rule for [data-rs-hidden="1"] so LinkedIn re-renders can never flicker a hidden card back.

(() => {
  const PILL_ID = 'rolescout-time-filter-pill';
  const STYLE_ID = 'rolescout-time-filter-style';
  const SESSION_KEY = 'rolescout:max-hours';
  const SESSION_TTL_MS = 30 * 60 * 1000; // 30 min safety expiry
  const CLOAK_MAX_MS = 1200; // Hard cap so list can never stay hidden

  let activeMaxHours: number | null = null;
  let started = false;
  let disabled = false;
  let cloaked = false;
  let cloakReleaseTimer: number | null = null;
  let observer: MutationObserver | null = null;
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
      // sessionStorage may be unavailable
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

  function injectStyles(): void {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = [
      '[data-rs-hidden="1"] { display: none !important; }',
      'html[data-rs-cloak="1"] main ul, html[data-rs-cloak="1"] main [role="list"] { visibility: hidden !important; }',
    ].join('\n');
    (document.head || document.documentElement).appendChild(style);
  }

  function enableCloak(): void {
    if (cloaked || disabled) return;
    injectStyles();
    cloaked = true;
    document.documentElement.setAttribute('data-rs-cloak', '1');
    if (cloakReleaseTimer !== null) window.clearTimeout(cloakReleaseTimer);
    cloakReleaseTimer = window.setTimeout(releaseCloak, CLOAK_MAX_MS);
  }

  function releaseCloak(): void {
    if (!cloaked) return;
    cloaked = false;
    document.documentElement.removeAttribute('data-rs-cloak');
    if (cloakReleaseTimer !== null) {
      window.clearTimeout(cloakReleaseTimer);
      cloakReleaseTimer = null;
    }
  }

  function readJobsTprMaxHours(): number | null {
    if (!isJobsPage()) return null;
    try {
      const tpr = new URLSearchParams(window.location.search).get('f_TPR');
      if (tpr === 'r3600') return 1;
      if (tpr === 'r43200') return 12;
      return null;
    } catch {
      return null;
    }
  }

  // Resolve initial filter at document_start:
  // 1. #rs-max-hours=<N> hash (Posts & direct links, captured before SPA strips it)
  // 2. f_TPR=r3600|r43200 on LinkedIn Jobs (survives LinkedIn's 302 redirect!)
  // 3. Tab-scoped sessionStorage fallback (survives SPA navigation)
  const initialHashHours = readHashMaxHours();
  const initialTprHours = readJobsTprMaxHours();
  if (initialHashHours !== null) {
    saveSessionMaxHours(initialHashHours);
    activeMaxHours = initialHashHours;
  } else if (initialTprHours !== null) {
    saveSessionMaxHours(initialTprHours);
    activeMaxHours = initialTprHours;
  } else {
    activeMaxHours = readSessionMaxHours();
  }

  // Engage the anti-flash cloak immediately if we already know this tab is filtered.
  if (activeMaxHours !== null) {
    enableCloak();
  }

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

    // Posts-style compact age token: "5m •", "2h •", "2hr •", "1d"
    const compactMatch = cleaned.match(/^(\d+)\s*(sec|min|hrs|hr|mo|yr|s|m|h|d|w)\b/i);
    if (compactMatch) {
      const n = Number(compactMatch[1]);
      const unit = compactMatch[2].toLowerCase();
      if (unit === 's' || unit === 'sec') return n / 3600;
      if (unit === 'm' || unit === 'min') return n / 60;
      if (unit === 'h' || unit === 'hr' || unit === 'hrs') return n;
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
      const spans = Array.from(
        subDesc.querySelectorAll<HTMLElement>('span[aria-hidden="true"], span'),
      );
      for (const s of spans) {
        const parsed = parseAgeInHours(s.textContent ?? '');
        if (parsed !== null) return parsed;
      }
      const fallback = parseAgeInHours(subDesc.textContent ?? '');
      if (fallback !== null) return fallback;
    }

    // Fallback 1: look right next to LinkedIn's "Visibility: Global/Connections" icon in the header.
    const visEl = card.querySelector<HTMLElement>(
      '[aria-label*="Visibility" i], [alt*="Visibility" i], img[alt*="Visible" i]',
    );
    if (visEl?.parentElement) {
      const headerText = (visEl.parentElement.textContent ?? '').replace(/[•·]/g, ' ').trim();
      const tokens = headerText.split(/\s+/);
      for (const tok of tokens) {
        const parsed = parseAgeInHours(tok);
        if (parsed !== null) return parsed;
      }
    }

    // Fallback 2: inspect short leaf elements near the top of the card (no layout thrash, SDUI-safe).
    const leafEls = Array.from(
      card.querySelectorAll<HTMLElement>('time, span[aria-hidden="true"], span, p, div'),
    ).slice(0, 60);
    for (const el of leafEls) {
      if (el.children.length > 0) continue;
      const stripped = (el.textContent ?? '').replace(/[•·]/g, ' ').trim();
      if (stripped.length > 0 && stripped.length <= 24) {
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
    // Use textContent (no layout thrash) instead of innerText for fast pre-paint filtering.
    const text = (card.textContent || '').slice(0, 600);
    return parseAgeInHours(text);
  }

  function deduplicateTopLevel(nodes: HTMLElement[]): HTMLElement[] {
    return nodes.filter((el) => !nodes.some((other) => other !== el && other.contains(el)));
  }

  function isVisuallyHidden(el: HTMLElement): boolean {
    const cls = el.className;
    if (typeof cls === 'string' && /(sr-only|visually-hidden|a11y-text|offscreen)/i.test(cls)) {
      return true;
    }
    return false;
  }

  /**
   * Finds the exact outermost job card wrapper on LinkedIn's newer SDUI Jobs UI
   * (/jobs/search-results/), where cards do NOT use legacy <li>, role="listitem",
   * or data-job-id attributes.
   *
   * Important: LinkedIn renders BOTH an sr-only "Posted X hours ago" span AND a visible
   * "X hours ago" span inside each card. We anchor on visible/primary timestamp nodes and
   * resolve each card's own wrapper ([role="button"], or the nearest ancestor with <= 1
   * distinct card dismiss/job container) so paired sr-only + visible spans never cancel each other out.
   */
  function collectJobCardsFallback(): HTMLElement[] {
    const main = document.querySelector<HTMLElement>('main') ?? document.body;
    const mainRect = main.getBoundingClientRect();
    const isTwoColumn = mainRect.width >= 760;
    const splitX = mainRect.left + mainRect.width * 0.48;

    const agoHosts: HTMLElement[] = [];
    const seenHosts = new Set<HTMLElement>();
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    let textNode: Node | null;

    while ((textNode = walker.nextNode())) {
      const raw = (textNode.textContent ?? '').trim();
      if (!raw || raw.length > 60) continue;
      if (!/\bago\b/i.test(raw) && !/^(posted\s+)?(just now|now)\b/i.test(raw)) continue;
      if (parseAgeInHours(raw) === null) continue;

      const host = textNode.parentElement;
      if (!host || seenHosts.has(host)) continue;
      if (isVisuallyHidden(host)) continue;
      if (
        host.closest(
          '.jobs-search__job-details, .jobs-details, [data-view-name*="job-details"], script, style, noscript',
        )
      ) {
        continue;
      }
      // On desktop two-column layout, ignore the right-hand job detail pane timestamp.
      if (isTwoColumn) {
        const rect = host.getBoundingClientRect();
        if (rect.width > 0 && rect.left > splitX) continue;
      }
      seenHosts.add(host);
      agoHosts.push(host);
    }

    if (agoHosts.length === 0) return [];

    // First pass: prefer enclosing [role="button"] / [role="listitem"] / li card wrapper directly.
    const directCards: HTMLElement[] = [];
    const unresolvedHosts: HTMLElement[] = [];
    for (const host of agoHosts) {
      const card = host.closest<HTMLElement>(
        '[role="button"], [role="listitem"], li, [data-view-name*="job-card"], [data-job-id], [data-occludable-job-id]',
      );
      if (
        card &&
        card !== main &&
        card !== document.body &&
        (card.textContent || '').length < 1500 &&
        !card.closest('.jobs-search__job-details, .jobs-details, [data-view-name*="job-details"]')
      ) {
        directCards.push(card);
      } else {
        unresolvedHosts.push(host);
      }
    }

    // Second pass: walk up from any remaining hosts, ignoring sibling sr-only/visible duplicate
    // timestamps by counting distinct card heights/parents instead of raw node count.
    const walkedCards: HTMLElement[] = [];
    for (const host of unresolvedHosts) {
      let node: HTMLElement = host;
      let parent = node.parentElement;
      while (parent && parent !== document.body && parent !== main) {
        // Stop once the ancestor holds more than 1 job card (approx 2+ distinct timestamps > 40px apart
        // vertically, or > 1 dismiss button).
        const others = unresolvedHosts.filter((other) => parent!.contains(other));
        const hasMultipleRows = others.some((other) => {
          const r1 = host.getBoundingClientRect();
          const r2 = other.getBoundingClientRect();
          return Math.abs(r1.top - r2.top) > 40;
        });
        if (hasMultipleRows) break;
        node = parent;
        parent = node.parentElement;
      }
      if (node !== host && (node.textContent || '').length < 1500) {
        walkedCards.push(node);
      }
    }

    return deduplicateTopLevel([...directCards, ...walkedCards]);
  }

  function getFeedPostHeadings(root: ParentNode): HTMLElement[] {
    return Array.from(root.querySelectorAll<HTMLElement>('h2')).filter(
      (h2) => (h2.textContent ?? '').trim().toLowerCase() === 'feed post',
    );
  }

  /**
   * Finds the exact outermost card element for each post on LinkedIn's new SDUI Posts UI,
   * where posts do NOT have legacy feed-shared-update-v2 / role="listitem" / data-urn attrs.
   * Each post has a single <h2>Feed post</h2> heading, so walking up while the ancestor
   * still contains only that 1 heading yields the exact post wrapper regardless of class names.
   */
  function collectPostCardsByHeading(): HTMLElement[] {
    const main = document.querySelector<HTMLElement>('main') ?? document.body;
    const allHeadings = getFeedPostHeadings(main);
    if (allHeadings.length === 0) return [];

    const cards: HTMLElement[] = [];
    for (const h2 of allHeadings) {
      let node: HTMLElement = h2;
      let parent = node.parentElement;
      while (
        parent &&
        parent !== document.body &&
        parent.tagName !== 'MAIN' &&
        parent.getAttribute('role') !== 'region'
      ) {
        const headingCount = getFeedPostHeadings(parent).length;
        if (headingCount > 1) break;
        node = parent;
        parent = node.parentElement;
      }
      if (node !== h2) {
        cards.push(node);
      }
    }
    return deduplicateTopLevel(cards);
  }

  function collectCards(): HTMLElement[] {
    if (isPostsPage()) {
      const legacyNodes = Array.from(
        document.querySelectorAll<HTMLElement>(
          'main div.feed-shared-update-v2, main ul > li.artdeco-card, main [role="listitem"], main [data-urn^="urn:li:activity:"]',
        ),
      );
      const legacy = deduplicateTopLevel(legacyNodes);
      if (legacy.length > 0) return legacy;

      return collectPostCardsByHeading();
    }

    if (isJobsPage()) {
      const classic = Array.from(
        document.querySelectorAll<HTMLElement>(
          'li.scaffold-layout__list-item, li.jobs-search-results__list-item, div[data-job-id], li[data-occludable-job-id]',
        ),
      );
      const filteredClassic = deduplicateTopLevel(classic).filter(
        (el) =>
          !el.closest('.jobs-search__job-details, .jobs-details') &&
          getJobCardAgeHours(el) !== null,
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
      releaseCloak();
      clearSessionMaxHours();
      observer?.disconnect();
      observer = null;
      document.querySelectorAll<HTMLElement>('[data-rs-hidden="1"]').forEach((el) => {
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
    } else if (totalCards > 0) {
      nextText = `RoleScout: ≤ ${activeMaxHours}h only (${totalCards} shown)`;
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

    injectStyles();
    const cards = collectCards();
    let parsedCount = 0;
    let hiddenCount = 0;

    for (const card of cards) {
      const ageHours = isPostsPage()
        ? getPostCardAgeHours(card)
        : getJobCardAgeHours(card);

      if (ageHours !== null) {
        parsedCount += 1;
        if (ageHours > activeMaxHours) {
          card.dataset.rsHidden = '1';
          hiddenCount += 1;
        } else if (card.dataset.rsHidden === '1') {
          // Only un-hide if a recycled card genuinely shows a fresh timestamp.
          delete card.dataset.rsHidden;
        }
      } else if (card.dataset.rsHidden === '1') {
        // Keep already-hidden cards hidden even if inner text temporarily changes during re-render.
        hiddenCount += 1;
      }
    }

    // Release the anti-flash cloak as soon as the initial batch is parsed & filtered!
    if (cloaked && parsedCount > 0) {
      releaseCloak();
    }

    updatePill(cards.length, hiddenCount);
  }

  function mutationTouchesOnlyPill(mutations: MutationRecord[]): boolean {
    if (!pillEl) return false;
    return mutations.every((m) => pillEl!.contains(m.target));
  }

  function startFiltering(maxHours: number): void {
    if (disabled || !isValidHours(maxHours)) return;
    activeMaxHours = maxHours;
    injectStyles();

    const boot = () => {
      if (disabled || activeMaxHours === null || !document.body) return;
      applyFilter();

      if (!started) {
        started = true;
        observer = new MutationObserver((mutations) => {
          if (mutationTouchesOnlyPill(mutations)) return;
          // Run synchronously in microtask (BEFORE browser paint) so older cards never flash!
          applyFilter();
        });
        observer.observe(document.body, { childList: true, subtree: true });

        window.setTimeout(() => {
          applyFilter();
          releaseCloak();
        }, CLOAK_MAX_MS);
      }
    };

    if (document.body) {
      boot();
    } else {
      document.addEventListener('DOMContentLoaded', boot, { once: true });
    }
  }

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
          if (activeMaxHours === null) enableCloak();
          startFiltering(bgHours);
        }
      });
    } catch {
      // ignore
    }
  }
})();
