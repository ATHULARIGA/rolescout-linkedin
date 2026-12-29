# RoleScout for LinkedIn

A clean, lightweight **Manifest V3 browser extension** and **companion web app** for **LinkedIn Jobs & Posts** search launching, an exact-timestamp **Fresh Jobs** feed (`1h` / `12h` / `24h`), and reusable outreach **Templates**.

- **Download Extension (`.zip`)**: [rolescout-linkedin.vercel.app](https://rolescout-linkedin.vercel.app)
- **Web App (No Install)**: [rolescout-linkedin.vercel.app/app.html](https://rolescout-linkedin.vercel.app/app.html)
- **Repository**: [github.com/ATHULARIGA/rolescout-linkedin](https://github.com/ATHULARIGA/rolescout-linkedin)

---

## Features

### Search (LinkedIn Jobs & Posts + Strict Live Feed)
- **Filters**: `Contract` / `Full Time` toggle and `Last Hour` / `Last 12 Hours` / `Last 24 Hours` selector (with live counts).
- **Live Jobs Feed (inline in Search)**: Powered by `GET /api/jobs` with strict `postedAt` Unix-timestamp filtering — selecting **Last Hour** shows **only `<= 60m` jobs** (never 2h/3h/22h jobs). Uses live public boards (**Arbeitnow** & **Jobicy**) out of the box, plus optional **RapidAPI JSearch** key in Settings for LinkedIn/Indeed/Glassdoor.
- **Location & Mode** (collapsible): Optional location, work mode (`Any`, `Remote`, `Hybrid`, `On-site`), and query toggles:
  - *Exclude `#opentowork` posts* (on by default — uses simple single-term `NOT #opentowork`, since LinkedIn breaks on grouped `NOT (...)` phrases).
  - *Prioritize recruiter contact / resume instructions* (off by default — adds `send resume`, `email`, `DM me`, `@`).
  - *Append `contract` keyword in Jobs* (on by default — keeps contract roles prioritized when LinkedIn drops `f_JT=C`).
  - *Use exact quoted role phrase in Posts* (off by default for higher match rates).
  - *Require hiring intent keywords in Posts* (off by default).
  - Live **Posts query preview** line.
- **Daily Pack**: Star up to **6 roles** to pin them into a compact **Daily Pack** bar with one-click **Open Posts (N)** and **Open Jobs (N)** multi-tab launchers.
- **Custom Titles**: Add and delete custom job titles under `Custom Titles`, plus inline role/category search filter.
- **11 Pre-loaded Categories (75 roles)**: Backend (10), Frontend (7), ServiceNow (6), VMware / Infrastructure (6), Data Engineering & Analytics (8), Cloud & DevOps (7), AI, ML & Data Science (6), Cybersecurity (7), Salesforce & CRM (6), Testing / QA (6), and Project / Product Management (6).
- **Quick Actions & Multi-Board Launch**: Blue **Posts** and green **Jobs** buttons on every role, plus a **`⋯` menu** to open the same role on **Indeed** (`24h`), **Naukri** (`India · 1d`), **Dice** (`US Contract/FT`), or **Wellfound** (`Startups`), or copy the raw **Posts Boolean query** / **LinkedIn Jobs URL**.

### Fresh Jobs (Exact Timestamp Feed)
- Powered by `GET /api/jobs` with strict `postedAt` Unix-timestamp filtering: **`<= 1h`**, **`<= 12h`**, and **`<= 24h`**.
- Deduplicates by `company + title`, sorts strictly **newest first**, displays live counts on each window pill, and shows relative ages (e.g., `15m ago`, `1h 30m ago`).
- **Default (zero API key required)**: Live public tech feeds from **Arbeitnow** and **Jobicy**.
- **Optional multi-board upgrade**: Add a **RapidAPI JSearch** key in Settings (or `RAPIDAPI_KEY` on Vercel) to include LinkedIn, Indeed, and Glassdoor listings.

### Templates
- **6 pre-built templates**: Quick Connection Note (300-char counter), Contract Role Outreach, Hiring Manager Intro, Polite Follow-Up, Direct Job Application DM, and Candidate Submission Summary.
- Dynamic placeholders (`{{firstName}}`, `{{fullName}}`, `{{title}}`, `{{company}}`, `{{role}}`, `{{location}}`, `{{linkedinUrl}}`, `{{senderName}}`, `{{senderContact}}`) with inline **Recipient Name**, **Company**, and **Target Role** fields.
- Create, edit, and delete custom templates, saved locally.

### Settings & Backup
- Optional **RapidAPI JSearch** key for multi-board Fresh Jobs.
- Sender profile (`name`, `title`, `company`, `contact`) for templates.
- **Export JSON** backup (API keys excluded) and **Reset Defaults**.

---

## Quick Start — Browser Extension

Works on **Google Chrome**, **Microsoft Edge**, and **Brave** (Manifest V3). Requires only minimal permissions: `storage`, `tabs`, and `sidePanel` (no content scripts or broad host permissions).

1. Download `rolescout-extension.zip` from [rolescout-linkedin.vercel.app](https://rolescout-linkedin.vercel.app) and unzip it.
2. Open `chrome://extensions` and toggle **Developer mode** ON (top right).
3. Drag the extracted folder (containing `manifest.json`) onto the page, or click **Load unpacked**.

*(Alternatively, run `npm install && npm run build` and load `dist/`.)*

---

## Known LinkedIn Search Behavior

Verified live against signed-in LinkedIn accounts using the AI Job Search experience (`/jobs/search-results/`):
- **Time windows collapsed**: `/jobs/search-results/` collapses `f_TPR=r3600` (1h), `f_TPR=r43200` (12h), and `f_TPR=r86400` (24h) into **Past 24 hours**. Use the **Fresh Jobs** tab for strict timestamp cutoffs.
- **Chronological sorting ignored on Jobs**: Keeps relevance ranking even with `sortBy=DD` (LinkedIn **Posts** still sorts `Latest` within `past-24h`).
- **Contract filter stripped**: Removes `f_JT=C`. RoleScout appends `contract` to Jobs `keywords` when **Contract** is active.

---

## Project Structure

```text
rolescout-extension/
├── api/
│   └── jobs.ts                  # GET /api/jobs (Arbeitnow, Jobicy, optional JSearch)
├── public/
│   ├── icons/                   # 16, 32, 48, 128 px PNG icons
│   └── manifest.json            # Minimal MV3 manifest (storage, tabs, sidePanel)
├── scripts/
│   ├── build-web.mjs            # Builds web-dist/ download page, /app.html, and .zip
│   └── generate-icons.mjs       # Pure-Node SDF PNG icon generator
├── src/
│   ├── components/
│   │   ├── FreshJobsTab.tsx     # Strict 1h / 12h / 24h jobs feed UI
│   │   ├── Icon.tsx             # Lucide icon mapper
│   │   ├── SearchTab.tsx        # Filters, 11 categories, Boolean & URL copy
│   │   ├── SettingsModal.tsx    # Optional JSearch key, sender info, backup
│   │   └── TemplatesTab.tsx     # Outreach template manager & live preview
│   ├── lib/
│   │   ├── defaults.ts          # 11 categories (75 roles) & 6 templates
│   │   ├── jobs.ts              # Timestamp filtering, dedup, relative age
│   │   ├── linkedin.ts          # Jobs/Posts URL & Boolean builders
│   │   ├── storage.ts           # chrome.storage.local / localStorage + backup helper
│   │   └── types.ts             # Shared TypeScript interfaces
│   ├── App.tsx                  # Shell for popup, sidepanel, and webapp modes
│   ├── background.ts            # MV3 service worker (Side Panel helper)
│   ├── index.css                # Tailwind v4 + context styles
│   └── main.tsx                 # React root + PWA service worker registration
├── tests/
│   └── core.test.mjs            # Unit tests (Node test runner + tsx)
├── web-public/
│   ├── manifest.webmanifest     # PWA manifest (start_url: /app.html)
│   └── sw.js                    # Network-first shell service worker
├── popup.html
├── sidepanel.html
├── web.html
├── vercel.json
├── vite.config.ts
└── vite.web.config.ts
```

---

## Development & Testing

```bash
npm install
npm run icons      # Regenerate PNG icons
npm run build      # Build MV3 extension into dist/ + typecheck
npm run build:web  # Build dist/, web-dist/ (/, /app.html, rolescout-extension.zip)
npm test           # Run unit tests
```

Optional Vercel environment variable: `RAPIDAPI_KEY` (for JSearch multi-board **Fresh Jobs**).

Pushes to `main` automatically build and deploy to [rolescout-linkedin.vercel.app](https://rolescout-linkedin.vercel.app).
