import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  buildJobBoardUrl,
  buildLinkedInJobsUrl,
  buildLinkedInPostsUrl,
  buildPostsBooleanQuery,
  renderTemplate,
} from '../src/lib/linkedin.ts';
import {
  classifyContract,
  filterAndSortFreshJobs,
  formatRelativeAge,
} from '../src/lib/jobs.ts';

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
  assert.equal(url.hash, '#rs-max-hours=1');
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
  assert.equal(url.hash, '#rs-max-hours=12');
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
    'Python Backend Developer AND (contract OR C2C OR W2)',
  );
  assert.equal(broadQ.includes('NOT '), false);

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

test('Template rendering substitutes recipient, role, and sender tokens', () => {
  const result = renderTemplate(
    {
      subject: '{{role}} at {{company}}',
      body: 'Hi {{firstName}}, reaching out from {{senderName}} ({{senderContact}}).',
    },
    {
      recipientName: 'Marcus Chen',
      recipientCompany: 'Datadog',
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
      postedAt: nowSec - 15 * 60,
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
      postedAt: nowSec - 5 * 3600,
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
      postedAt: nowSec - 20 * 3600,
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
      postedAt: nowSec - 30 * 3600,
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

test('Posts Boolean query applies noise filter and recruiter contact preset', () => {
  const broadPrefs = {
    employmentType: 'contract',
    timeFilter: '24h',
    workMode: 'any',
    location: '',
    strictHiringPosts: false,
    exactPhrase: false,
    includeContractKeyword: true,
    excludeOpenToWork: true,
    recruiterContactOnly: false,
    pinnedRoles: [],
  };
  const broadQ = buildPostsBooleanQuery('Python Backend Developer', broadPrefs);
  assert.equal(
    broadQ,
    'Python Backend Developer AND (contract OR C2C OR W2) NOT #opentowork',
  );

  const contactPrefs = {
    ...broadPrefs,
    excludeOpenToWork: false,
    recruiterContactOnly: true,
  };
  assert.match(buildPostsBooleanQuery('Java Developer', contactPrefs), /send resume/);
  assert.equal(
    buildPostsBooleanQuery('Java Developer', contactPrefs).includes('NOT ('),
    false,
  );
});

test('Multi-board URL builders target Indeed, Naukri, Dice, and Wellfound', () => {
  const prefs = {
    employmentType: 'contract',
    timeFilter: '24h',
    workMode: 'remote',
    location: 'Austin, TX',
    strictHiringPosts: false,
    exactPhrase: false,
    includeContractKeyword: true,
    excludeOpenToWork: true,
    recruiterContactOnly: false,
    pinnedRoles: [],
  };
  const indeed = new URL(buildJobBoardUrl('indeed', 'Java Developer', prefs));
  assert.equal(indeed.hostname, 'www.indeed.com');
  assert.equal(indeed.searchParams.get('fromage'), '1');
  assert.equal(indeed.searchParams.get('jt'), 'contract');
  assert.equal(indeed.searchParams.get('l'), 'Austin, TX');

  const naukri = new URL(buildJobBoardUrl('naukri', 'Java Developer', prefs));
  assert.equal(naukri.hostname, 'www.naukri.com');
  assert.equal(naukri.pathname, '/java-developer-jobs');
  assert.equal(naukri.searchParams.get('jobAge'), '1');

  const dice = new URL(buildJobBoardUrl('dice', 'Java Developer', prefs));
  assert.equal(dice.hostname, 'www.dice.com');
  assert.equal(dice.searchParams.get('filters.postedDate'), 'ONE');
  assert.equal(dice.searchParams.get('filters.employmentType'), 'CONTRACTS');

  const wellfound = new URL(buildJobBoardUrl('wellfound', 'Java Developer', prefs));
  assert.equal(wellfound.hostname, 'wellfound.com');
  assert.equal(wellfound.searchParams.get('q'), 'Java Developer');
});

test('Built dist bundle has valid MV3 manifest, icons, and minimal permissions', () => {
  const distDir = resolve(process.cwd(), 'dist');
  const manifest = JSON.parse(readFileSync(resolve(distDir, 'manifest.json'), 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.ok(existsSync(resolve(distDir, manifest.action.default_popup)));
  assert.ok(existsSync(resolve(distDir, manifest.side_panel.default_path)));
  assert.ok(existsSync(resolve(distDir, manifest.background.service_worker)));
  assert.ok(existsSync(resolve(distDir, 'filter.js')));
  assert.equal(manifest.host_permissions, undefined);
  const filterJs = readFileSync(resolve(distDir, 'filter.js'), 'utf8');
  assert.equal(/^\s*(import|export)\s/m.test(filterJs), false, 'filter.js must be a classic IIFE script');
  for (const size of ['16', '32', '48', '128']) {
    assert.ok(existsSync(resolve(distDir, manifest.icons[size])));
  }
});
