export type EmploymentType = 'contract' | 'full_time';
export type TimeFilter = '1h' | '12h' | '24h';
export type WorkMode = 'any' | 'remote' | 'hybrid' | 'onsite';
export type JobBoardId = 'indeed' | 'naukri' | 'dice' | 'wellfound';
export type MainTab = 'search' | 'templates';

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
  excludeOpenToWork: boolean;
  recruiterContactOnly: boolean;
  pinnedRoles: string[];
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

export interface ExtensionSettings {
  jobsApiKey?: string;
  theme?: 'light' | 'dark';
  sender: SenderProfile;
}

export interface StorageSchema {
  searchPrefs: SearchPreferences;
  categories: JobCategory[];
  templates: MessageTemplate[];
  settings: ExtensionSettings;
}

export interface OpenSidePanelRequest {
  type: 'OPEN_SIDE_PANEL';
  windowId?: number;
}

export interface OpenFilteredTabRequest {
  type: 'OPEN_FILTERED_TAB';
  url: string;
  active?: boolean;
  maxHours?: number | null;
}

export interface GetTabFilterRequest {
  type: 'GET_TAB_FILTER';
}

export interface ClearTabFilterRequest {
  type: 'CLEAR_TAB_FILTER';
}

export type WorkerRequest =
  | OpenSidePanelRequest
  | OpenFilteredTabRequest
  | GetTabFilterRequest
  | ClearTabFilterRequest;

export interface WorkerResponse<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}
