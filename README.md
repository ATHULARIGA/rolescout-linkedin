# RoleScout for LinkedIn

LinkedIn **Jobs & Posts** search launcher, **Fresh Jobs** exact-timestamp feed (`1h` / `12h` / `24h`), outreach **Templates**, and **Contacts** lookup (Demo Mode, Hunter.io, Apollo.io, People Data Labs) with local CRM & CSV export.

Ships as both:
1. **Chrome / Edge / Brave Extension (Manifest V3)** — `dist/` (downloadable zip on Vercel)
2. **Download & Setup Page + Standalone Web App** — deployed on Vercel (`https://rolescout-linkedin.vercel.app`, app at `/app.html`)

## Features

- **Search (JobMate-style)**
  - `Contract` / `Full Time` toggle and `Last Hour` / `Last 12 Hours` / `Last 24 Hours` filter
  - Broad default Boolean Posts queries (no over-restrictive exact quoting), optional exact-phrase & strict hiring-intent toggles, and live query preview
  - Jobs **Contract** keyword fallback so LinkedIn's AI Job Search redirect (`/jobs/search-results/`) still prioritizes contract roles even when it strips `f_JT=C`
  - Hover **Copy Boolean query** and **Copy Jobs URL** (`f_TPR=r3600` / `r43200` / `r86400`) icons
  - 11 pre-loaded tech & IT staffing categories + custom titles
- **Fresh Jobs (Exact Timestamp Filtering)**
  - Backed by `/api/jobs` (Vercel Function)
  - Strictly enforces `<= 1h`, `<= 12h`, and `<= 24h` cutoffs and sorts newest first with live pill counts
  - Zero-key default uses live **Arbeitnow** and **Jobicy** feeds
  - Optional **RapidAPI JSearch** key (in Settings or `RAPIDAPI_KEY` env var on Vercel) adds LinkedIn, Indeed & Glassdoor listings
- **Templates**
  - 6 pre-built templates with dynamic placeholders (`{{firstName}}`, `{{fullName}}`, `{{title}}`, `{{company}}`, `{{role}}`, `{{location}}`, `{{linkedinUrl}}`, `{{senderName}}`, `{{senderContact}}`)
  - 300-char counter for LinkedIn connection notes, auto-fill from active profile/contact, full create/edit/delete
- **Contacts & CRM**
  - **Extension mode**: detects visible LinkedIn Profile (`/in/...`) and People Search (`/search/results/people/...`) cards on request
  - **Web App mode (`/app.html`)**: manual LinkedIn URL / Name + Company lookup + Bulk Paste (up to 50 candidates)
  - Built-in **Demo Mode** (synthetic `.example` emails & `555` numbers) plus BYOK support for **Hunter.io**, **Apollo.io**, and **People Data Labs**
  - Saved list with status tags (`New`, `Contacted`, `Replied`, `Archived`), notes, email copy, and RFC 4180 **CSV export** (formula-injection protected)

## Scripts

```bash
npm install
npm run icons      # Regenerate PNG extension icons
npm run build      # Build MV3 extension into dist/ + typecheck
npm run build:web  # Build extension, /app.html web app, download page, and rolescout-extension.zip into web-dist/
npm test           # Run unit tests
```

## Load Unpacked Extension

1. Run `npm run build` (or download `rolescout-extension.zip` from https://rolescout-linkedin.vercel.app and unzip it).
2. Open `chrome://extensions` and enable **Developer mode**.
3. Drag the extracted folder (containing `manifest.json`) onto the page, or click **Load unpacked**.

## Optional Vercel Environment Variables

Set these in Vercel Project Settings if you want shared server-side keys (never commit `.env*` files):

- `HUNTER_API_KEY`
- `APOLLO_API_KEY`
- `PDL_API_KEY`
- `RAPIDAPI_KEY` *(for JSearch multi-board Fresh Jobs feed)*

## Security & Responsible Use

- Contact detection only reads text visibly rendered in your open LinkedIn tab upon explicit click (no background crawling, auto-pagination, or session token access).
- API keys entered in the UI stay in local browser storage and are excluded from JSON backups.
- `/api/enrich` and `/api/test-key` forward keys in memory only (never logged or stored).
