import {
  DEFAULT_CATEGORIES,
  DEFAULT_SEARCH_PREFS,
  DEFAULT_SETTINGS,
  DEFAULT_TEMPLATES,
} from './defaults';
import type { StorageSchema } from './types';

const STORAGE_KEY_DEFAULTS: StorageSchema = {
  searchPrefs: DEFAULT_SEARCH_PREFS,
  categories: DEFAULT_CATEGORIES,
  templates: DEFAULT_TEMPLATES,
  settings: DEFAULT_SETTINGS,
};

function hasChromeStorage(): boolean {
  return (
    typeof chrome !== 'undefined' &&
    Boolean(chrome.storage) &&
    Boolean(chrome.storage.local)
  );
}

const LOCAL_PREFIX = 'rolescout:';

export async function getStoreValue<K extends keyof StorageSchema>(
  key: K,
): Promise<StorageSchema[K]> {
  const fallback = STORAGE_KEY_DEFAULTS[key];
  if (hasChromeStorage()) {
    const result = await chrome.storage.local.get(key);
    return (result[key] as StorageSchema[K] | undefined) ?? fallback;
  }
  try {
    const raw = window.localStorage.getItem(`${LOCAL_PREFIX}${key}`);
    return raw ? (JSON.parse(raw) as StorageSchema[K]) : fallback;
  } catch {
    return fallback;
  }
}

export async function setStoreValue<K extends keyof StorageSchema>(
  key: K,
  value: StorageSchema[K],
): Promise<void> {
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [key]: value });
    return;
  }
  try {
    window.localStorage.setItem(`${LOCAL_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // Ignore quota errors in browser preview fallback mode.
  }
}

export async function loadAllState(): Promise<StorageSchema> {
  const keys = Object.keys(STORAGE_KEY_DEFAULTS) as Array<keyof StorageSchema>;
  const entries = await Promise.all(
    keys.map(async (k) => [k, await getStoreValue(k)] as const),
  );
  const out = Object.fromEntries(entries) as unknown as StorageSchema;
  out.settings = {
    jobsApiKey: out.settings?.jobsApiKey ?? '',
    theme: out.settings?.theme === 'dark' ? 'dark' : 'light',
    sender: { ...DEFAULT_SETTINGS.sender, ...(out.settings?.sender ?? {}) },
  };
  const savedPrefs = out.searchPrefs ?? DEFAULT_SEARCH_PREFS;
  if ((savedPrefs.prefsVersion ?? 1) < 3) {
    out.searchPrefs = {
      ...DEFAULT_SEARCH_PREFS,
      ...savedPrefs,
      strictHiringPosts: (savedPrefs.prefsVersion ?? 1) < 2 ? false : (savedPrefs.strictHiringPosts ?? false),
      exactPhrase: (savedPrefs.prefsVersion ?? 1) < 2 ? false : (savedPrefs.exactPhrase ?? false),
      includeContractKeyword: savedPrefs.includeContractKeyword ?? true,
      excludeOpenToWork: savedPrefs.excludeOpenToWork ?? true,
      recruiterContactOnly: savedPrefs.recruiterContactOnly ?? false,
      pinnedRoles: Array.isArray(savedPrefs.pinnedRoles) ? savedPrefs.pinnedRoles : [],
      prefsVersion: 3,
    };
    setStoreValue('searchPrefs', out.searchPrefs).catch(() => {});
  } else {
    out.searchPrefs = {
      ...DEFAULT_SEARCH_PREFS,
      ...savedPrefs,
      pinnedRoles: Array.isArray(savedPrefs.pinnedRoles) ? savedPrefs.pinnedRoles : [],
    };
  }
  return out;
}

export async function resetDefaults(): Promise<Pick<StorageSchema, 'categories' | 'templates'>> {
  await setStoreValue('categories', DEFAULT_CATEGORIES);
  await setStoreValue('templates', DEFAULT_TEMPLATES);
  return { categories: DEFAULT_CATEGORIES, templates: DEFAULT_TEMPLATES };
}

export function exportBackupJson(state: StorageSchema): string {
  const sanitized: StorageSchema = {
    ...state,
    settings: {
      ...state.settings,
      jobsApiKey: '',
    },
  };
  return JSON.stringify(
    {
      version: 2,
      exportedAt: new Date().toISOString(),
      data: sanitized,
    },
    null,
    2,
  );
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
