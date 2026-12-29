export type EmploymentType = 'contract' | 'full_time';
export type TimeFilter = '1h' | '12h' | '24h';
export type WorkMode = 'any' | 'remote' | 'hybrid' | 'onsite';
export type EnrichmentProvider = 'demo' | 'hunter' | 'apollo' | 'pdl';
export type ContactStatus = 'new' | 'contacted' | 'replied' | 'archived';
export type MainTab = 'search' | 'jobs' | 'templates' | 'contacts';

export interface FreshJobItem {
  id: string;
  title: string;
  company: string;
  location: string;
  remote: boolean;
  employmentLabel: string;
  isContract: boolean;
  url: string;
  source: string;
  postedAt: number; // Unix seconds
}

export interface FreshJobsResponse {
  ok: boolean;
  sourceMode: 'jsearch' | 'public';
  sources: string[];
  window: TimeFilter;
  generatedAt: number;
  counts: {
    h1: number;
    h12: number;
    h24: number;
    totalMatched: number;
  };
  jobs: FreshJobItem[];
  notice?: string;
  error?: string;
}

export interface RoleItem {
  id: string;
  title: string;
  icon: string;
  isCustom?: boolean;
}

export interface JobCategory {
  id: string;
  name: string;
  icon: string;
  roles: RoleItem[];
}

export interface SearchPreferences {
  employmentType: EmploymentType;
  timeFilter: TimeFilter;
  workMode: WorkMode;
  location: string;
  strictHiringPosts: boolean;
  exactPhrase: boolean;
  includeContractKeyword: boolean;
  prefsVersion?: number;
}

export type TemplateChannel =
  | 'connection'
  | 'recruiter_dm'
  | 'hiring_manager'
  | 'followup'
  | 'submission'
  | 'application';

export interface MessageTemplate {
  id: string;
  name: string;
  channel: TemplateChannel;
  subject?: string;
  body: string;
  isCustom?: boolean;
}

export interface SenderProfile {
  name: string;
  title: string;
  company: string;
  contact: string;
}

export interface ProviderKeys {
  hunter: string;
  apollo: string;
  pdl: string;
}

export interface ExtensionSettings {
  provider: EnrichmentProvider;
  apiKeys: ProviderKeys;
  revealPersonalEmails: boolean;
  jobsApiKey?: string;
  sender: SenderProfile;
}

export interface DetectedProfile {
  id: string;
  fullName: string;
  firstName: string;
  lastName: string;
  title: string;
  company: string;
  companyDomain?: string;
  location: string;
  linkedinUrl: string;
  avatarUrl?: string;
  avatarInitials: string;
}

export interface EnrichedEmail {
  address: string;
  type: 'work' | 'personal' | 'unknown';
  status: 'verified' | 'likely' | 'unverified' | 'demo';
  confidence?: number;
}

export interface EnrichmentResult {
  provider: EnrichmentProvider;
  isDemo: boolean;
  emails: EnrichedEmail[];
  phones: string[];
  companyDomain?: string;
  companyName?: string;
  jobTitle?: string;
  location?: string;
  creditsNote?: string;
  revealedAt: string;
}

export interface SavedContact extends DetectedProfile {
  enrichment?: EnrichmentResult;
  status: ContactStatus;
  notes: string;
  savedAt: string;
}

export type LinkedInPageKind = 'profile' | 'search' | 'unsupported';

export interface PageDetectionResponse {
  pageKind: LinkedInPageKind;
  url: string;
  pageTitle: string;
  profiles: DetectedProfile[];
  detectedAt: string;
  message?: string;
}

export interface StorageSchema {
  searchPrefs: SearchPreferences;
  categories: JobCategory[];
  templates: MessageTemplate[];
  settings: ExtensionSettings;
  savedContacts: SavedContact[];
  revealedCache: Record<string, EnrichmentResult>;
}

export interface EnrichMessageRequest {
  type: 'ENRICH_PROFILE';
  profile: DetectedProfile;
  provider: EnrichmentProvider;
  apiKey: string;
  revealPersonalEmails: boolean;
}

export interface TestKeyMessageRequest {
  type: 'TEST_PROVIDER_KEY';
  provider: Exclude<EnrichmentProvider, 'demo'>;
  apiKey: string;
}

export interface OpenSidePanelRequest {
  type: 'OPEN_SIDE_PANEL';
  windowId?: number;
}

export interface ContentDetectRequest {
  type: 'DETECT_LINKEDIN_PAGE';
}

export type WorkerRequest =
  | EnrichMessageRequest
  | TestKeyMessageRequest
  | OpenSidePanelRequest;

export interface WorkerResponse<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}
