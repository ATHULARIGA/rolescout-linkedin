import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  buildLinkedInJobsUrl,
  buildLinkedInPostsUrl,
  buildManualProfile,
  buildPostsBooleanQuery,
  extractLinkedInHandle,
  inferCompanyDomain,
  parseBulkProfileLines,
  renderTemplate,
  splitFullName,
  suggestNameFromLinkedInUrl,
} from '../src/lib/linkedin.ts';
import { generateDemoEnrichment } from '../src/lib/enrichment.ts';
import {
  classifyContract,
  filterAndSortFreshJobs,
  formatRelativeAge,
} from '../src/lib/jobs.ts';
import { contactsToCsv } from '../src/lib/csv.ts';

test('Jobs URL encodes Contract + 1h + Remote + Location + contract keyword fallback', () => {
  const url = new URL(
    buildLinkedInJobsUrl('Java Spring Boot Developer', {
      employmentType: 'contract',
      timeFilter: '1h',
      workMode: 'remote',
      location: 'United States',
      strictHiringPosts: false,
      exactPhrase: false,
      includeContractKeyword: true,
    }),
  );
  assert.equal(url.origin + url.pathname, 'https://www.linkedin.com/jobs/search/');
  assert.equal(url.searchParams.get('keywords'), 'Java Spring Boot Developer contract');
  assert.equal(url.searchParams.get('f_JT'), 'C');
  assert.equal(url.searchParams.get('f_TPR'), 'r3600');
  assert.equal(url.searchParams.get('f_WT'), '2');
  assert.equal(url.searchParams.get('sortBy'), 'DD');
  assert.equal(url.searchParams.get('location'), 'United States');
});

test('Jobs URL skips duplicate contract keyword when already present or disabled', () => {
  const already = new URL(
    buildLinkedInJobsUrl('Contract Java Developer', {
      employmentType: 'contract',
      timeFilter: '24h',
      workMode: 'any',
      location: '',
      strictHiringPosts: false,
      exactPhrase: false,
      includeContractKeyword: true,
    }),
  );
  assert.equal(already.searchParams.get('keywords'), 'Contract Java Developer');

  const disabled = new URL(
    buildLinkedInJobsUrl('Java Developer', {
      employmentType: 'contract',
      timeFilter: '24h',
      workMode: 'any',
      location: '',
      strictHiringPosts: false,
      exactPhrase: false,
      includeContractKeyword: false,
    }),
  );
  assert.equal(disabled.searchParams.get('keywords'), 'Java Developer');
});

test('Jobs URL encodes Full Time + 12h + Hybrid without contract keyword', () => {
  const url = new URL(
    buildLinkedInJobsUrl('React Developer', {
      employmentType: 'full_time',
      timeFilter: '12h',
      workMode: 'hybrid',
      location: '',
      strictHiringPosts: false,
      exactPhrase: false,
      includeContractKeyword: true,
    }),
  );
  assert.equal(url.searchParams.get('keywords'), 'React Developer');
  assert.equal(url.searchParams.get('f_JT'), 'F');
  assert.equal(url.searchParams.get('f_TPR'), 'r43200');
  assert.equal(url.searchParams.get('f_WT'), '3');
  assert.equal(url.searchParams.has('location'), false);
});

test('Posts Boolean query defaults broad and supports strict/exact mode', () => {
  const broadPrefs = {
    employmentType: 'contract',
    timeFilter: '24h',
    workMode: 'any',
    location: '',
    strictHiringPosts: false,
    exactPhrase: false,
    includeContractKeyword: true,
  };
  const broadQ = buildPostsBooleanQuery('Python Backend Developer', broadPrefs);
  assert.equal(
    broadQ,
    'Python Backend Developer AND (contract OR C2C OR W2 OR 1099 OR freelance)',
  );
  assert.equal(broadQ.includes('"Python Backend Developer"'), false);

  const strictPrefs = {
    employmentType: 'contract',
    timeFilter: '24h',
    workMode: 'any',
    location: 'Austin, TX',
    strictHiringPosts: true,
    exactPhrase: true,
    includeContractKeyword: true,
  };
  const strictQ = buildPostsBooleanQuery('ServiceNow Developer', strictPrefs);
  assert.match(strictQ, /"ServiceNow Developer"/);
  assert.match(strictQ, /C2C/);
  assert.match(strictQ, /hiring/);
  assert.match(strictQ, /"Austin, TX"/);

  const url = new URL(buildLinkedInPostsUrl('ServiceNow Developer', strictPrefs));
  assert.equal(url.pathname, '/search/results/content/');
  assert.equal(url.searchParams.get('datePosted'), '"past-24h"');
  assert.equal(url.searchParams.get('sortBy'), '"date_posted"');
});

test('LinkedIn handle, company domain, and full name parsing work cleanly', () => {
  assert.equal(
    extractLinkedInHandle('https://www.linkedin.com/in/jane-doe-123/?trk=public'),
    'jane-doe-123',
  );
  assert.equal(extractLinkedInHandle('https://example.com/profile'), null);
  assert.equal(inferCompanyDomain('Stripe, Inc.'), 'stripe.com');
  assert.deepEqual(splitFullName('Priya Sharma'), {
    firstName: 'Priya',
    lastName: 'Sharma',
    initials: 'PS',
  });
});

test('Template rendering substitutes profile, role, and sender tokens', () => {
  const result = renderTemplate(
    {
      subject: '{{role}} at {{company}}',
      body: 'Hi {{firstName}}, reaching out from {{senderName}} ({{senderContact}}).',
    },
    {
      profile: {
        id: '1',
        fullName: 'Marcus Chen',
        firstName: 'Marcus',
        lastName: 'Chen',
        title: 'Cloud Architect',
        company: 'Datadog',
        location: 'New York, NY',
        linkedinUrl: 'https://www.linkedin.com/in/marcus-chen-demo',
        avatarInitials: 'MC',
      },
      sender: {
        name: 'Alex',
        title: 'Recruiter',
        company: 'StaffCo',
        contact: 'alex@staffco.example',
      },
      targetRole: 'Kubernetes Engineer',
    },
  );
  assert.equal(result.subject, 'Kubernetes Engineer at Datadog');
  assert.equal(
    result.body,
    'Hi Marcus, reaching out from Alex (alex@staffco.example).',
  );
});

test('Demo enrichment produces clearly synthetic .example emails & 555 phones', () => {
  const res = generateDemoEnrichment({
    id: 'demo-1',
    fullName: 'Priya Sharma',
    firstName: 'Priya',
    lastName: 'Sharma',
    title: 'Staff Java Engineer',
    company: 'Stripe',
    companyDomain: 'stripe.com',
    location: 'Seattle, WA',
    linkedinUrl: 'https://www.linkedin.com/in/priya-sharma-demo',
    avatarInitials: 'PS',
  });
  assert.equal(res.isDemo, true);
  assert.equal(res.provider, 'demo');
  assert.ok(res.emails.length >= 1);
  assert.ok(res.emails[0].address.endsWith('.example'));
  assert.match(res.phones[0], /^\+1 \(555\)/);
});

test('CSV export quotes commas and mitigates formula injection', () => {
  const csv = contactsToCsv([
    {
      id: 'c1',
      fullName: '=EVIL()',
      firstName: 'Evil',
      lastName: 'Test',
      title: 'Engineer, Senior',
      company: 'Acme "Corp"',
      location: 'Remote',
      linkedinUrl: 'https://www.linkedin.com/in/test',
      avatarInitials: 'ET',
      status: 'new',
      notes: '+SUM(1,2)',
      savedAt: '2026-12-29T00:00:00.000Z',
    },
  ]);
  assert.match(csv, /^Full Name,Title,Company/);
  assert.match(csv, /'=EVIL\(\)/);
  assert.match(csv, /"Engineer, Senior"/);
  assert.match(csv, /"Acme ""Corp"""/);
  assert.match(csv, /"'\+SUM\(1,2\)"/);
});

test('Built dist bundle has valid manifest, icons, and self-contained content.js', () => {
  const distDir = resolve(process.cwd(), 'dist');
  const manifest = JSON.parse(readFileSync(resolve(distDir, 'manifest.json'), 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.ok(existsSync(resolve(distDir, manifest.action.default_popup)));
  assert.ok(existsSync(resolve(distDir, manifest.side_panel.default_path)));
  assert.ok(existsSync(resolve(distDir, manifest.background.service_worker)));
  assert.ok(existsSync(resolve(distDir, 'content.js')));
  for (const size of ['16', '32', '48', '128']) {
    assert.ok(existsSync(resolve(distDir, manifest.icons[size])));
  }
  const contentJs = readFileSync(resolve(distDir, 'content.js'), 'utf8');
  assert.equal(/^\s*(import|export)\s/m.test(contentJs), false, 'content.js must be a classic IIFE script');
});

test('Manual LinkedIn URL and bulk paste parsers build clean profiles', () => {
  assert.equal(
    suggestNameFromLinkedInUrl('https://www.linkedin.com/in/priya-sharma-b4277a191/'),
    'Priya Sharma',
  );
  const manual = buildManualProfile({
    linkedinUrl: 'linkedin.com/in/jane-doe-12345',
    company: 'Stripe, Inc.',
  });
  assert.ok(manual);
  assert.equal(manual.fullName, 'Jane Doe');
  assert.equal(manual.companyDomain, 'stripe.com');
  assert.equal(manual.linkedinUrl, 'https://linkedin.com/in/jane-doe-12345');

  const bulk = parseBulkProfileLines(
    'Jane Doe, Stripe, https://www.linkedin.com/in/jane-doe\nAlex Rivera, Datadog, Staff SRE\n\n',
  );
  assert.equal(bulk.length, 2);
  assert.equal(bulk[0].linkedinUrl, 'https://www.linkedin.com/in/jane-doe');
  assert.equal(bulk[1].company, 'Datadog');
  assert.equal(bulk[1].title, 'Staff SRE');
});

test('Fresh Jobs strict timestamp filtering separates 1h, 12h, and 24h cleanly', () => {
  const nowSec = 1800000000;
  const raw = [
    {
      id: 'j1',
      title: 'Senior Java Contract Developer',
      company: 'Alpha',
      location: 'Remote',
      remote: true,
      employmentLabel: 'Contract',
      isContract: true,
      url: 'https://example.com/1',
      source: 'Test',
      postedAt: nowSec - 15 * 60, // 15m ago
    },
    {
      id: 'j2',
      title: 'Java Spring Engineer',
      company: 'Beta',
      location: 'Berlin',
      remote: false,
      employmentLabel: 'Full-time',
      isContract: false,
      url: 'https://example.com/2',
      source: 'Test',
      postedAt: nowSec - 5 * 3600, // 5h ago
    },
    {
      id: 'j3',
      title: 'Java Backend Lead',
      company: 'Gamma',
      location: 'London',
      remote: false,
      employmentLabel: 'Full-time',
      isContract: false,
      url: 'https://example.com/3',
      source: 'Test',
      postedAt: nowSec - 20 * 3600, // 20h ago
    },
    {
      id: 'j4',
      title: 'Java Old Role',
      company: 'Delta',
      location: 'Paris',
      remote: false,
      employmentLabel: 'Full-time',
      isContract: false,
      url: 'https://example.com/4',
      source: 'Test',
      postedAt: nowSec - 30 * 3600, // 30h ago (excluded from 24h)
    },
    {
      id: 'j1-dup',
      title: 'Senior Java Contract Developer',
      company: 'Alpha',
      location: 'Remote',
      remote: true,
      employmentLabel: 'Contract',
      isContract: true,
      url: 'https://example.com/1-older',
      source: 'Other',
      postedAt: nowSec - 45 * 60,
    },
  ];

  const r1 = filterAndSortFreshJobs(raw, { query: 'Java', window: '1h', nowSec });
  assert.deepEqual(r1.counts, { h1: 1, h12: 2, h24: 3, totalMatched: 4 });
  assert.equal(r1.jobs.length, 1);
  assert.equal(r1.jobs[0].id, 'j1');

  const r12 = filterAndSortFreshJobs(raw, { query: 'Java', window: '12h', nowSec });
  assert.deepEqual(r12.jobs.map((j) => j.id), ['j1', 'j2']);

  const r24Contract = filterAndSortFreshJobs(raw, {
    query: 'Java',
    type: 'contract',
    window: '24h',
    nowSec,
  });
  assert.deepEqual(r24Contract.jobs.map((j) => j.id), ['j1']);

  assert.equal(classifyContract(['C2C Java Role']), true);
  assert.equal(classifyContract(['Permanent Full-Time']), false);
  assert.equal(formatRelativeAge(nowSec - 900, nowSec), '15m ago');
  assert.equal(formatRelativeAge(nowSec - 5400, nowSec), '1h 30m ago');
});
