# RoleScout for LinkedIn

A **Manifest V3 browser extension** and **companion web app** combining **JobMate-style** LinkedIn Jobs & Posts search launching and outreach templates with **SignalHire-style** profile detection, contact lookup, local CRM, and CSV export.

- **Download Extension (`.zip`)**: [rolescout-linkedin.vercel.app](https://rolescout-linkedin.vercel.app)
- **Web App (No Install)**: [rolescout-linkedin.vercel.app/app.html](https://rolescout-linkedin.vercel.app/app.html)
- **Repository**: [github.com/ATHULARIGA/rolescout-linkedin](https://github.com/ATHULARIGA/rolescout-linkedin)

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
  - [Search (LinkedIn Jobs & Posts)](#search-linkedin-jobs--posts)
  - [Fresh Jobs (Exact Timestamp Feed)](#fresh-jobs-exact-timestamp-feed)
  - [Templates](#templates)
  - [Contacts & Local CRM](#contacts--local-crm)
  - [Settings & Backup](#settings--backup)
- [Quick Start — Browser Extension](#quick-start--browser-extension)
- [Standalone Web App & PWA](#standalone-web-app--pwa)
- [Known LinkedIn Search Behavior](#known-linkedin-search-behavior)
- [API Reference](#api-reference)
- [Environment Variables](#environment-variables)
- [Project Structure](#project-structure)
- [Development & Testing](#development--testing)
- [Deployment](#deployment)
- [Security & Responsible Use](#security--responsible-use)

---

## Overview

RoleScout ships two targets from one React + TypeScript + Tailwind codebase:

| Capability | Browser Extension (`dist/`) | Web App (`/app.html`) |
| :--- | :---: | :---: |
| LinkedIn Jobs & Posts launcher (11 categories, 75 roles) | Yes | Yes |
| Strict `1h` / `12h` / `24h` **Fresh Jobs** feed (`/api/jobs`) | Yes | Yes |
| Outreach **Templates** with variable substitution | Yes | Yes |
| Auto-detect visible LinkedIn Profile / People Search tabs | Yes | — |
| Manual LinkedIn URL lookup + Bulk Paste (up to 50 lines) | — | Yes |
| Demo Mode + Hunter.io / Apollo.io / PDL enrichment | Yes (MV3 worker) | Yes (`/api/enrich` proxy) |
| Saved CRM (statuses, notes) & RFC 4180 CSV export | Yes | Yes |
| Dockable Chrome Side Panel | Yes | — |
| Installable as a standalone PWA | — | Yes |
| Storage backend | `chrome.storage.local` | `localStorage` |

---

## Features

### Search (LinkedIn Jobs & Posts)

- **Filters**: `Contract` / `Full Time` toggle and `Last Hour` / `Last 12 Hours` / `Last 24 Hours` selector.
- **Location & Mode** (collapsible): Optional location, work mode (`Any`, `Remote`, `Hybrid`, `On-site`), and query toggles:
  - *Append `contract` keyword in Jobs* (on by default — keeps contract roles prioritized when LinkedIn drops `f_JT=C`).
  - *Use exact quoted role phrase in Posts* (off by default for higher match rates).
  - *Require hiring intent keywords in Posts* (off by default; adds `hiring / "looking for" / urgent / requirement / opening`).
  - Live **Posts query preview** line.
- **Custom Titles**: Add and delete custom job titles under `Custom Titles`, plus inline role/category search filter.
- **Pre-loaded Categories** (11 categories, 75 roles):
  | Category | Roles | Category | Roles |
  | :--- | :---: | :--- | :---: |
  | Backend | 10 | AI, ML & Data Science | 6 |
  | Frontend | 7 | Cybersecurity | 7 |
  | ServiceNow | 6 | Salesforce & CRM | 6 |
  | VMware / Infrastructure | 6 | Testing / QA | 6 |
  | Data Engineering & Analytics | 8 | Project / Product Management | 6 |
  | Cloud & DevOps | 7 | **Total** | **75** |
- **Quick Actions**: One-click blue **Posts** and green **Jobs** buttons on every role, plus hover icons to copy the raw **Posts Boolean query** or the **Jobs URL** (`f_TPR=r3600` / `r43200` / `r86400`).

### Fresh Jobs (Exact Timestamp Feed)

- Powered by `GET /api/jobs` with strict `postedAt` Unix-timestamp filtering: **`<= 1h`**, **`<= 12h`**, and **`<= 24h`**.
- Deduplicates listings by normalized `company + title`, sorts strictly **newest first**, displays live counts on each window pill, and shows relative ages (e.g., `15m ago`, `1h 30m ago`).
- **Default (no API key required)**: Pulls live public tech listings from **Arbeitnow** and **Jobicy**.
- **Optional multi-board upgrade**: Supply a **RapidAPI JSearch** key in Settings (or `RAPIDAPI_KEY` on Vercel) to include LinkedIn, Indeed, and Glassdoor postings with exact `job_posted_at_timestamp` values.
- Supports keyword, location, and employment type (`All Types`, `Contract Only`, `Full-Time`) filtering plus direct **View Job** and link copy actions.

### Templates

- **6 pre-built templates**:
  - `Quick Connection Note` (with 300-character LinkedIn note counter)
  - `Contract Role Outreach`
  - `Hiring Manager Intro`
  - `Polite Follow-Up`
  - `Direct Job Application DM`
  - `Candidate Submission Summary`
- **Supported variables**: `{{firstName}}`, `{{fullName}}`, `{{title}}`, `{{company}}`, `{{role}}`, `{{location}}`, `{{linkedinUrl}}`, `{{senderName}}`, `{{senderContact}}`.
- Auto-fills from the currently detected LinkedIn profile (extension) or any contact's **Draft / Template** button (with a `×` button to clear personalization).
- Create, edit, and delete custom templates, persisted locally.

### Contacts & Local CRM

- **Extension Mode**:
  - Context-aware detection for LinkedIn **Profile pages** (`/in/...`) and **People Search pages** (`/search/results/people/...`).
  - Guided empty state on unsupported pages with expandable page guides, **Try Demo Preview**, and **LinkedIn People** shortcut.
  - Bulk select, reveal (rate-paced sequentially for live APIs), and save search result cards.
- **Web App Mode (`/app.html`)**:
  - **Manual Contact Lookup** form: paste a LinkedIn `/in/...` URL (auto-populates **Full Name** from the slug), company, optional domain override, title, and location.
  - **Bulk Paste**: import up to 50 candidates at once (`Name, Company, LinkedIn URL` — comma, tab, or pipe separated).
- **Enrichment Providers**:
  - **Demo Mode** (built-in, zero setup): generates clearly labeled synthetic RFC 2606 `.example` emails and `+1 (555)` numbers.
  - **Hunter.io** (`GET /v2/email-finder` via `X-API-KEY` header)
  - **Apollo.io** (`POST /api/v1/people/match` via `x-api-key` header; optional personal email reveal)
  - **People Data Labs** (`GET /v5/person/enrich` via `X-Api-Key` header)
- **Saved Contacts CRM**:
  - Search and filter by status (`New`, `Contacted`, `Replied`, `Archived`).
  - Inline notes, copy single email / phone / all emails, jump straight into **Templates**.
  - **CSV Export**: RFC 4180 compliant with spreadsheet formula-injection neutralization.

### Settings & Backup

- Choose active contact enrichment provider, store masked BYOK API keys locally, and verify keys with the **Test** button.
- Optional **RapidAPI JSearch** key for multi-board Fresh Jobs.
- Configure sender profile (`name`, `title`, `company`, `contact`) for templates.
- **Export JSON** backup (API keys are automatically stripped) and **Reset Defaults** (restores categories and templates without touching saved contacts).

---

## Quick Start — Browser Extension

Works on **Google Chrome**, **Microsoft Edge**, and **Brave** (Manifest V3).

### Option A: Download from Vercel (Fastest)

1. Visit [rolescout-linkedin.vercel.app](https://rolescout-linkedin.vercel.app) and click **Download Extension (.zip)**.
2. Unzip `rolescout-extension.zip` to a folder containing `manifest.json`.
3. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`) and enable **Developer mode** (top right).
4. Drag the extracted folder onto the page (or click **Load unpacked** and select it).
5. Pin **RoleScout** from the toolbar extensions menu and refresh any open LinkedIn tab once.

### Option B: Build from Source

```bash
npm install
npm run build
```

Then load the generated `dist/` folder via **Load unpacked** in `chrome://extensions`.

---

## Standalone Web App & PWA

Open [rolescout-linkedin.vercel.app/app.html](https://rolescout-linkedin.vercel.app/app.html) directly in any desktop or mobile browser—no extension install required.

- When supported by your browser, click **Install App** in the header (or **Add to Home Screen** on mobile) to run it in its own window via `manifest.webmanifest` and the network-first service worker (`web-public/sw.js`).
- Live enrichment calls automatically route through `/api/enrich` and `/api/test-key` to avoid browser CORS restrictions.

---

## Known LinkedIn Search Behavior

Verified live against signed-in LinkedIn accounts using the AI Job Search experience (`/jobs/search-results/`):

- **Time windows collapsed**: LinkedIn redirects `/jobs/search/` to `/jobs/search-results/` and collapses `f_TPR=r3600` (1h), `f_TPR=r43200` (12h), and `f_TPR=r86400` (24h) into **Past 24 hours**. RoleScout surfaces a warning banner and offers the **Fresh Jobs** tab for strict timestamp cutoffs plus a hover **Copy Jobs URL** button for Incognito/logged-out testing.
- **Chronological sorting ignored on Jobs**: LinkedIn's AI Job Search keeps relevance ranking even when `sortBy=DD` is present. (LinkedIn **Posts** continues to honor `date_posted` sorting within `past-24h`.)
- **Contract filter stripped**: `/jobs/search-results/` removes `f_JT=C`. RoleScout mitigates this by appending `contract` to Jobs `keywords` when **Contract** is active (configurable inside **Location & Mode**).
- **Broad Posts queries**: Multi-word exact-phrase quoting combined with mandatory hiring-intent clauses often yields 0 posts in a 24-hour window, so RoleScout defaults to unquoted role keywords + `AND (contract OR C2C OR W2 OR 1099 OR freelance)`.

---

## API Reference

Vercel compiles files in `api/` as Node.js Serverless Functions using standard Web `Request`/`Response` handlers.

| Endpoint | Method | Purpose | Key Header (optional) |
| :--- | :---: | :--- | :--- |
| `/api/jobs` | `GET` | Strict `1h`/`12h`/`24h` jobs feed sorted newest first | `x-rapidapi-key` |
| `/api/enrich` | `POST` | Server-side CORS-free proxy for Demo / Hunter / Apollo / PDL | `x-provider-key` |
| `/api/test-key` | `POST` | Verifies Hunter / Apollo / PDL API key validity | `x-provider-key` |

### `GET /api/jobs`

Query parameters:
- `q` — optional keyword (e.g., `Java`, `Python`, `DevOps`)
- `location` — optional substring filter (e.g., `Remote`, `Berlin`)
- `window` — `1h` | `12h` | `24h` (default: `24h`)
- `type` — `all` | `contract` | `full_time` (default: `all`)
- `source` — `auto` | `jsearch` | `public` (default: `auto`)

Response caching uses `s-maxage=60, stale-while-revalidate=120` only for anonymous public-board requests, and `no-store` whenever a user key header or JSearch is used.

### `POST /api/enrich`

Body:
```json
{
  "provider": "demo",
  "revealPersonalEmails": false,
  "profile": {
    "fullName": "Jane Doe",
    "firstName": "Jane",
    "lastName": "Doe",
    "company": "Stripe",
    "linkedinUrl": "https://www.linkedin.com/in/jane-doe"
  }
}
```

### `POST /api/test-key`

Body:
```json
{
  "provider": "hunter"
}
```

---

## Environment Variables

All environment variables are optional. Leave them unset for Demo Mode + public Fresh Jobs boards + user-supplied BYOK keys, or set them in **Vercel Project Settings → Environment Variables** for shared access:

| Variable | Provider | Used By |
| :--- | :--- | :--- |
| `HUNTER_API_KEY` | Hunter.io Email Finder v2 | `/api/enrich`, `/api/test-key` |
| `APOLLO_API_KEY` | Apollo.io People Match v1 | `/api/enrich`, `/api/test-key` |
| `PDL_API_KEY` | People Data Labs Person Enrich v5 | `/api/enrich`, `/api/test-key` |
| `RAPIDAPI_KEY` | RapidAPI JSearch (multi-board jobs) | `/api/jobs` |

Never commit `.env*` files—they are excluded by `.gitignore`.

---

## Project Structure

```text
rolescout-extension/
├── api/                         # Vercel Node.js serverless functions
│   ├── enrich.ts                # POST /api/enrich
│   ├── jobs.ts                  # GET  /api/jobs (Arbeitnow, Jobicy, optional JSearch)
│   └── test-key.ts              # POST /api/test-key
├── public/                      # MV3 static assets copied into dist/
│   ├── icons/                   # 16, 32, 48, 128 px PNG icons
│   └── manifest.json            # Chrome Manifest V3 configuration
├── scripts/
│   ├── build-web.mjs            # Builds web-dist/ download page, /app.html, and .zip
│   └── generate-icons.mjs       # Pure-Node SDF PNG icon generator
├── src/
│   ├── components/
│   │   ├── ContactsTab.tsx      # Page detection, manual lookup, bulk paste, CRM & CSV
│   │   ├── FreshJobsTab.tsx     # Strict 1h / 12h / 24h jobs feed UI
│   │   ├── Icon.tsx             # Lucide icon mapper
│   │   ├── SearchTab.tsx        # JobMate-style filters, categories, Boolean preview
│   │   ├── SettingsModal.tsx    # Provider keys, JSearch key, sender info, backup
│   │   └── TemplatesTab.tsx     # Outreach template manager & live preview
│   ├── lib/
│   │   ├── csv.ts               # RFC 4180 CSV exporter (formula-injection safe)
│   │   ├── defaults.ts          # 11 categories (75 roles), 6 templates, demo profiles
│   │   ├── enrichment.ts        # Demo, Hunter.io, Apollo.io, and PDL adapters
│   │   ├── jobs.ts              # Timestamp cutoff filtering, dedup, relative age
│   │   ├── linkedin.ts          # Jobs/Posts URL builders & manual/bulk URL parsers
│   │   ├── storage.ts           # chrome.storage.local / localStorage + v2 migration
│   │   └── types.ts             # Shared TypeScript interfaces
│   ├── App.tsx                  # Shell supporting popup, sidepanel, and webapp modes
│   ├── background.ts            # MV3 service worker (enrichment & Side Panel API)
│   ├── content.ts               # On-demand LinkedIn DOM reader (bundled as IIFE)
│   ├── index.css                # Tailwind v4 + context styles
│   └── main.tsx                 # React root + PWA service worker registration
├── tests/
│   └── core.test.mjs            # Unit tests (Node test runner + tsx)
├── web-public/
│   ├── manifest.webmanifest     # PWA manifest (start_url: /app.html)
│   └── sw.js                    # Network-first shell service worker
├── popup.html                   # Extension popup entry (420×600)
├── sidepanel.html               # Extension Side Panel entry
├── web.html                     # Standalone Web App entry (renamed to /app.html)
├── vercel.json                  # Vercel buildCommand & outputDirectory config
├── vite.config.ts               # Extension popup/sidepanel/background Vite config
├── vite.content.config.ts       # Self-contained IIFE content script Vite config
└── vite.web.config.ts           # Web App Vite config (-> web-dist/)
```

---

## Development & Testing

| Command | Description |
| :--- | :--- |
| `npm install` | Install dependencies |
| `npm run icons` | Regenerate `public/icons/icon-{16,32,48,128}.png` |
| `npm run build` | Build MV3 extension into `dist/` + run `tsc --noEmit` |
| `npm run build:fast` | Build MV3 extension without typechecking |
| `npm run build:web` | Build `dist/`, build `web-dist/` (`/`, `/app.html`, `rolescout-extension.zip`) |
| `npm run build:all` | Alias for `npm run build:web` |
| `npm run dev` | Watch-rebuild the extension bundle |
| `npm run typecheck` | Run TypeScript typechecking (`tsc --noEmit`) |
| `npm test` | Run unit tests (`node --import tsx --test tests/core.test.mjs`) |

> **Note**: Both `scripts/generate-icons.mjs` and `scripts/build-web.mjs` use pure Node.js (`zlib`) with no external system binaries required, so builds work identically on macOS, Linux, Windows, and Vercel CI.

---

## Deployment

This repository is connected to Vercel (`resumate1/rolescout-linkedin`) using [vercel.json](vercel.json):

- **Build command**: `npm run build:web`
- **Output directory**: `web-dist`
- **Production branch**: `main` — every push automatically rebuilds `dist/`, refreshes `rolescout-extension.zip`, deploys `/`, `/app.html`, and all `/api/*` functions to [rolescout-linkedin.vercel.app](https://rolescout-linkedin.vercel.app).
- **Pull requests / feature branches**: Automatically create Vercel preview deployments.

---

## Security & Responsible Use

- **On-demand reading only**: `src/content.ts` reads only text visibly rendered in your open LinkedIn tab when requested. It makes no `fetch()` calls, loads no external CDN scripts, and performs no background crawling, auto-pagination, or session token extraction.
- **Local key storage**: API keys entered in Settings are stored only in `chrome.storage.local` (extension) or `localStorage` (web app) and are stripped from JSON backup downloads.
- **Stateless API proxies**: `/api/enrich`, `/api/test-key`, and `/api/jobs` forward user-supplied keys in memory only and never log or persist them. For multi-user team rollouts, prefer Vercel Environment Variables instead of client-side keys.
- **CSV safety**: Exported CSV cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` are prefixed with `'` to prevent spreadsheet formula injection.
- **Synthetic demo data**: Built-in Demo Mode uses RFC 2606 `.example` domains and `+1 (555)` placeholder phone numbers.
