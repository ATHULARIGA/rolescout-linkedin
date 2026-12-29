import { useCallback, useEffect, useRef, useState } from 'react';
import { Coins, Download, PanelRightOpen, Settings } from 'lucide-react';
import { ContactsTab } from './components/ContactsTab';
import { FreshJobsTab } from './components/FreshJobsTab';
import { SearchTab } from './components/SearchTab';
import { SettingsModal } from './components/SettingsModal';
import { TemplatesTab } from './components/TemplatesTab';
import { downloadTextFile } from './lib/csv';
import { DEMO_PROFILES } from './lib/defaults';
import { generateDemoEnrichment, testProviderKey } from './lib/enrichment';
import {
  exportBackupJson,
  loadAllState,
  resetDefaults,
  setStoreValue,
} from './lib/storage';
import type {
  DetectedProfile,
  EnrichmentProvider,
  EnrichmentResult,
  ExtensionSettings,
  JobCategory,
  MainTab,
  MessageTemplate,
  PageDetectionResponse,
  SavedContact,
  SearchPreferences,
  StorageSchema,
  WorkerResponse,
} from './lib/types';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isExtensionContext(): boolean {
  return (
    typeof chrome !== 'undefined' &&
    Boolean(chrome.runtime?.id) &&
    Boolean(chrome.tabs?.query)
  );
}

function BrandLogo() {
  return (
    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#2563eb] to-[#1648b8] shadow-sm">
      <svg
        viewBox="0 0 24 24"
        className="h-4.5 w-4.5"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="10.5" cy="10.5" r="5" stroke="#fff" strokeWidth="2.3" />
        <line
          x1="14.4"
          y1="14.4"
          x2="19"
          y2="19"
          stroke="#fff"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="10.5" cy="10.5" r="2" fill="#34d399" />
      </svg>
    </div>
  );
}

export default function App() {
  const [state, setState] = useState<StorageSchema | null>(null);
  const [tab, setTab] = useState<MainTab>('search');
  const [showSettings, setShowSettings] = useState(false);
  const [detection, setDetection] = useState<PageDetectionResponse | null>(null);
  const [detecting, setDetecting] = useState(false);
  const [demoModePreview, setDemoModePreview] = useState(false);
  const [templateProfile, setTemplateProfile] = useState<DetectedProfile | null>(null);
  const [templateCleared, setTemplateCleared] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);

  const scrollMainTop = useCallback(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0;
  }, []);

  const isPopup =
    typeof document !== 'undefined' && document.body.dataset.context === 'popup';
  const isWebApp =
    typeof document !== 'undefined' && document.body.dataset.context === 'webapp';

  useEffect(() => {
    if (!isWebApp) return;
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, [isWebApp]);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice.catch(() => {});
    setInstallPrompt(null);
  };

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2400);
  }, []);

  const refreshDetection = useCallback(async () => {
    setDetecting(true);
    setDemoModePreview(false);
    try {
      if (!isExtensionContext()) {
        setDetection({
          pageKind: 'unsupported',
          url: window.location.href,
          pageTitle: document.title,
          profiles: [],
          detectedAt: new Date().toISOString(),
        });
        return;
      }

      const [activeTab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });

      if (!activeTab?.id || !activeTab.url?.startsWith('https://www.linkedin.com/')) {
        setDetection({
          pageKind: 'unsupported',
          url: activeTab?.url ?? '',
          pageTitle: activeTab?.title ?? '',
          profiles: [],
          detectedAt: new Date().toISOString(),
        });
        return;
      }

      const response = (await chrome.tabs.sendMessage(activeTab.id, {
        type: 'DETECT_LINKEDIN_PAGE',
      })) as PageDetectionResponse | undefined;

      if (response) {
        setDetection(response);
        if (response.pageKind === 'profile' && response.profiles[0]) {
          setTemplateCleared(false);
          setTemplateProfile((prev) => prev ?? response.profiles[0]);
        }
      } else {
        setDetection({
          pageKind: 'unsupported',
          url: activeTab.url,
          pageTitle: activeTab.title ?? '',
          profiles: [],
          detectedAt: new Date().toISOString(),
        });
      }
    } catch {
      setDetection({
        pageKind: 'unsupported',
        url: '',
        pageTitle: '',
        profiles: [],
        detectedAt: new Date().toISOString(),
        message:
          'LinkedIn tab was open before RoleScout was loaded. Refresh the LinkedIn tab once and click the refresh icon.',
      });
    } finally {
      setDetecting(false);
    }
  }, []);

  useEffect(() => {
    loadAllState().then(setState);
    refreshDetection();
  }, [refreshDetection]);

  const updateSearchPrefs = (next: SearchPreferences) => {
    setState((prev) => (prev ? { ...prev, searchPrefs: next } : prev));
    setStoreValue('searchPrefs', next);
  };

  const addCustomRole = (title: string) => {
    setState((prev) => {
      if (!prev) return prev;
      const newRole = {
        id: `custom-${Date.now()}`,
        title,
        icon: 'briefcase',
        isCustom: true,
      };
      const hasCustomCat = prev.categories.some((c) => c.id === 'custom');
      const nextCategories: JobCategory[] = hasCustomCat
        ? prev.categories.map((c) =>
            c.id === 'custom' ? { ...c, roles: [newRole, ...c.roles] } : c,
          )
        : [
            {
              id: 'custom',
              name: 'Custom Titles',
              icon: 'sparkles',
              roles: [newRole],
            },
            ...prev.categories,
          ];
      setStoreValue('categories', nextCategories);
      return { ...prev, categories: nextCategories };
    });
    notify(`Added "${title}"`);
  };

  const deleteRole = (categoryId: string, roleId: string) => {
    setState((prev) => {
      if (!prev) return prev;
      const nextCategories = prev.categories
        .map((c) =>
          c.id === categoryId
            ? { ...c, roles: c.roles.filter((r) => r.id !== roleId) }
            : c,
        )
        .filter((c) => c.id !== 'custom' || c.roles.length > 0);
      setStoreValue('categories', nextCategories);
      return { ...prev, categories: nextCategories };
    });
    notify('Removed custom title');
  };

  const saveTemplates = (next: MessageTemplate[]) => {
    setState((prev) => (prev ? { ...prev, templates: next } : prev));
    setStoreValue('templates', next);
  };

  const saveSettings = (next: ExtensionSettings) => {
    setState((prev) => (prev ? { ...prev, settings: next } : prev));
    setStoreValue('settings', next);
    notify('Settings saved');
  };

  const handleTestKey = async (
    provider: Exclude<EnrichmentProvider, 'demo'>,
    apiKey: string,
  ): Promise<string> => {
    if (isExtensionContext()) {
      const resp = (await chrome.runtime.sendMessage({
        type: 'TEST_PROVIDER_KEY',
        provider,
        apiKey,
      })) as WorkerResponse<string>;
      if (!resp?.ok || !resp.data) {
        throw new Error(resp?.error || 'Could not verify API key.');
      }
      return resp.data;
    }
    if (isWebApp) {
      const res = await fetch('/api/test-key', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(apiKey.trim() ? { 'x-provider-key': apiKey.trim() } : {}),
        },
        body: JSON.stringify({ provider }),
      });
      const json = (await res.json().catch(() => null)) as WorkerResponse<string> | null;
      if (!res.ok || !json?.ok || !json.data) {
        throw new Error(json?.error || 'Could not verify API key.');
      }
      return json.data;
    }
    return testProviderKey(provider, apiKey);
  };

  const handleRevealProfile = async (
    profile: DetectedProfile,
    domainOverride?: string,
  ) => {
    if (!state) return;
    const provider = state.settings.provider;
    const effectiveProfile: DetectedProfile = domainOverride?.trim()
      ? { ...profile, companyDomain: domainOverride.trim() }
      : profile;
    const apiKey =
      provider === 'demo' ? '' : state.settings.apiKeys[provider];

    let result: EnrichmentResult;
    if (provider === 'demo') {
      result = generateDemoEnrichment(effectiveProfile);
    } else if (isExtensionContext()) {
      const resp = (await chrome.runtime.sendMessage({
        type: 'ENRICH_PROFILE',
        profile: effectiveProfile,
        provider,
        apiKey,
        revealPersonalEmails: state.settings.revealPersonalEmails,
      })) as WorkerResponse<EnrichmentResult>;
      if (!resp?.ok || !resp.data) {
        throw new Error(resp?.error || 'Contact lookup failed.');
      }
      result = resp.data;
    } else {
      // Standalone web app routes live API requests through /api/enrich (avoids CORS & supports Vercel env vars).
      const res = await fetch('/api/enrich', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(apiKey.trim() ? { 'x-provider-key': apiKey.trim() } : {}),
        },
        body: JSON.stringify({
          profile: effectiveProfile,
          provider,
          revealPersonalEmails: state.settings.revealPersonalEmails,
        }),
      });
      const json = (await res.json().catch(() => null)) as WorkerResponse<EnrichmentResult> | null;
      if (!res.ok || !json?.ok || !json.data) {
        throw new Error(json?.error || 'Contact lookup failed.');
      }
      result = json.data;
    }

    setState((prev) => {
      if (!prev) return prev;
      const nextCache = { ...prev.revealedCache, [profile.id]: result };
      setStoreValue('revealedCache', nextCache);
      const nextSaved = prev.savedContacts.map((c) =>
        c.id === profile.id ? { ...c, enrichment: result } : c,
      );
      if (nextSaved.some((c) => c.id === profile.id)) {
        setStoreValue('savedContacts', nextSaved);
      }
      return { ...prev, revealedCache: nextCache, savedContacts: nextSaved };
    });

    notify(
      result.isDemo
        ? `Demo contact generated for ${profile.firstName}`
        : result.emails.length
          ? `Found ${result.emails.length} email${result.emails.length === 1 ? '' : 's'} for ${profile.firstName}`
          : `No email found for ${profile.firstName}`,
    );
  };

  const handleSaveContact = (profile: DetectedProfile) => {
    setState((prev) => {
      if (!prev) return prev;
      if (prev.savedContacts.some((c) => c.id === profile.id)) {
        return prev;
      }
      const nextContact: SavedContact = {
        ...profile,
        enrichment: prev.revealedCache[profile.id],
        status: 'new',
        notes: '',
        savedAt: new Date().toISOString(),
      };
      const nextSaved = [nextContact, ...prev.savedContacts];
      setStoreValue('savedContacts', nextSaved);
      return { ...prev, savedContacts: nextSaved };
    });
    notify(`Saved ${profile.fullName}`);
  };

  const handleRemoveSaved = (id: string) => {
    setState((prev) => {
      if (!prev) return prev;
      const nextSaved = prev.savedContacts.filter((c) => c.id !== id);
      setStoreValue('savedContacts', nextSaved);
      return { ...prev, savedContacts: nextSaved };
    });
  };

  const handleUpdateSaved = (
    id: string,
    patch: Partial<Pick<SavedContact, 'status' | 'notes'>>,
  ) => {
    setState((prev) => {
      if (!prev) return prev;
      const nextSaved = prev.savedContacts.map((c) =>
        c.id === id ? { ...c, ...patch } : c,
      );
      setStoreValue('savedContacts', nextSaved);
      return { ...prev, savedContacts: nextSaved };
    });
  };

  const handleClearAllSaved = () => {
    setState((prev) => (prev ? { ...prev, savedContacts: [] } : prev));
    setStoreValue('savedContacts', []);
    notify('Cleared saved contacts');
  };

  const handleStartDemoPreview = () => {
    setDemoModePreview(true);
    setDetection({
      pageKind: 'search',
      url: 'https://www.linkedin.com/search/results/people/?demo=1',
      pageTitle: 'Demo Search Results',
      profiles: DEMO_PROFILES,
      detectedAt: new Date().toISOString(),
    });
  };

  const handleAddManualProfiles = (incoming: DetectedProfile[]) => {
    setDemoModePreview(false);
    setDetection((prev) => {
      const existing =
        prev?.pageKind === 'search' || prev?.pageKind === 'profile'
          ? prev.profiles
          : [];
      const merged = [...incoming];
      for (const p of existing) {
        if (!merged.some((m) => m.id === p.id)) merged.push(p);
      }
      return {
        pageKind: 'search',
        url: prev?.url ?? window.location.href,
        pageTitle: 'Lookup Queue',
        profiles: merged,
        detectedAt: new Date().toISOString(),
      };
    });
  };

  const handleUseInTemplate = (profile: DetectedProfile) => {
    setTemplateCleared(false);
    setTemplateProfile(profile);
    setTab('templates');
    scrollMainTop();
    notify(`Template pre-filled for ${profile.fullName}`);
  };

  const handleOpenSidePanel = async () => {
    if (!isExtensionContext()) {
      notify('Side Panel is available when loaded in Chrome.');
      return;
    }
    const [activeTab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (activeTab?.windowId !== undefined) {
      await chrome.runtime.sendMessage({
        type: 'OPEN_SIDE_PANEL',
        windowId: activeTab.windowId,
      });
      window.close();
    }
  };

  const handleExportBackup = () => {
    if (!state) return;
    downloadTextFile(
      `rolescout-backup-${new Date().toISOString().slice(0, 10)}.json`,
      exportBackupJson(state),
      'application/json',
    );
    notify('Backup JSON downloaded (API keys excluded)');
  };

  const handleResetDefaults = async () => {
    const restored = await resetDefaults();
    setState((prev) => (prev ? { ...prev, ...restored } : prev));
    notify('Restored default categories & templates');
  };

  if (!state) {
    return (
      <div className="flex h-full items-center justify-center bg-[#f3f6fb] text-[12px] text-slate-500">
        Loading RoleScout...
      </div>
    );
  }

  if (showSettings) {
    return (
      <div
        className={
          isWebApp
            ? 'mx-auto min-h-screen max-w-2xl bg-[#f3f6fb] md:my-6 md:min-h-0 md:overflow-hidden md:rounded-2xl md:border md:border-slate-200 md:shadow-xl'
            : 'h-full'
        }
      >
        <SettingsModal
          settings={state.settings}
          isWebApp={isWebApp}
          onSaveSettings={saveSettings}
          onTestKey={handleTestKey}
          onExportBackup={handleExportBackup}
          onResetDefaults={handleResetDefaults}
          onClose={() => setShowSettings(false)}
        />
      </div>
    );
  }

  const providerBadge =
    state.settings.provider === 'demo'
      ? 'Demo'
      : state.settings.provider === 'hunter'
        ? 'Hunter'
        : state.settings.provider === 'apollo'
          ? 'Apollo'
          : 'PDL';

  const detectedCount =
    detection && detection.pageKind !== 'unsupported'
      ? detection.profiles.length
      : 0;

  return (
    <div
      className={
        isWebApp
          ? 'mx-auto flex min-h-screen max-w-5xl flex-col bg-[#f3f6fb] md:my-5 md:min-h-[calc(100vh-2.5rem)] md:overflow-hidden md:rounded-2xl md:border md:border-slate-200/90 md:shadow-[0_14px_40px_rgba(15,23,42,0.08)]'
          : 'relative flex h-full flex-col bg-[#f3f6fb]'
      }
    >
      {/* Header */}
      <header className={`flex items-center justify-between border-b border-slate-200 bg-white ${isWebApp ? 'px-5 py-3' : 'px-3.5 py-2.5'}`}>
        <div className="flex min-w-0 items-center gap-2">
          <BrandLogo />
          <h1 className={`${isWebApp ? 'text-[18px]' : 'text-[16px]'} truncate font-extrabold tracking-tight text-[#1d5fd6]`}>
            RoleScout <span className="font-bold">for LinkedIn</span>
          </h1>
          {isWebApp && (
            <span className="hidden rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-[#1d5fd6] sm:inline-block">
              Web App
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isWebApp && installPrompt && (
            <button
              type="button"
              onClick={handleInstallPwa}
              className="flex items-center gap-1 rounded-full bg-[#1d5fd6] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#174db0]"
            >
              <Download className="h-3 w-3" />
              <span>Install App</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            title="Active contact lookup provider"
            className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-bold transition ${
              state.settings.provider === 'demo'
                ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
            }`}
          >
            <Coins className="h-3 w-3" />
            <span>{providerBadge}</span>
          </button>

          {isPopup && (
            <button
              type="button"
              onClick={handleOpenSidePanel}
              title="Open in Chrome Side Panel"
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            >
              <PanelRightOpen className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowSettings(true)}
            title="Settings"
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Primary Tabs */}
      <nav className="grid grid-cols-4 border-b border-slate-200 bg-white">
        {(
          [
            { id: 'search', label: 'Search' },
            { id: 'jobs', label: isWebApp ? 'Fresh Jobs' : 'Fresh' },
            { id: 'templates', label: 'Templates' },
            {
              id: 'contacts',
              label: 'Contacts',
              badge: detectedCount || state.savedContacts.length || 0,
              isDetected: detectedCount > 0,
            },
          ] as Array<{
            id: MainTab;
            label: string;
            badge?: number;
            isDetected?: boolean;
          }>
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                scrollMainTop();
              }}
              className={`relative flex items-center justify-center gap-1.5 py-2.5 text-[13px] font-semibold transition ${
                active
                  ? 'text-[#1d5fd6]'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <span>{item.label}</span>
              {Boolean(item.badge) && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                    item.isDetected
                      ? 'bg-[#107c41] text-white'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {item.badge}
                </span>
              )}
              {active && (
                <span className="absolute right-0 bottom-0 left-0 h-[2.5px] bg-[#1d5fd6]" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Scrollable Body */}
      <main
        ref={mainRef}
        className={isWebApp ? 'flex-1' : 'flex-1 overflow-y-auto rs-scroll'}
      >
        {tab === 'search' && (
          <SearchTab
            prefs={state.searchPrefs}
            categories={state.categories}
            isWebApp={isWebApp}
            onChangePrefs={updateSearchPrefs}
            onAddCustomRole={addCustomRole}
            onDeleteRole={deleteRole}
            onOpenFreshJobs={() => {
              setTab('jobs');
              scrollMainTop();
            }}
            onNotify={notify}
          />
        )}

        {tab === 'jobs' && (
          <FreshJobsTab
            initialTimeFilter={state.searchPrefs.timeFilter}
            initialLocation={state.searchPrefs.location}
            jobsApiKey={state.settings.jobsApiKey ?? ''}
            isWebApp={isWebApp}
            onOpenSettings={() => setShowSettings(true)}
            onNotify={notify}
          />
        )}

        {tab === 'templates' && (
          <TemplatesTab
            templates={state.templates}
            sender={state.settings.sender}
            defaultLocation={state.searchPrefs.location}
            isWebApp={isWebApp}
            activeProfile={
              templateCleared
                ? null
                : (templateProfile ?? detection?.profiles[0] ?? null)
            }
            onClearActiveProfile={() => {
              setTemplateProfile(null);
              setTemplateCleared(true);
            }}
            onSaveTemplates={saveTemplates}
            onNotify={notify}
          />
        )}

        {tab === 'contacts' && (
          <ContactsTab
            detection={detection}
            detecting={detecting}
            demoModePreview={demoModePreview}
            isWebApp={isWebApp}
            provider={state.settings.provider}
            revealedCache={state.revealedCache}
            savedContacts={state.savedContacts}
            onRefreshDetection={refreshDetection}
            onStartDemoPreview={handleStartDemoPreview}
            onExitDemoPreview={() => {
              refreshDetection();
              scrollMainTop();
            }}
            onAddManualProfiles={handleAddManualProfiles}
            onRevealProfile={handleRevealProfile}
            onSaveContact={handleSaveContact}
            onRemoveSaved={handleRemoveSaved}
            onUpdateSaved={handleUpdateSaved}
            onClearAllSaved={handleClearAllSaved}
            onUseInTemplate={handleUseInTemplate}
            onOpenSettings={() => setShowSettings(true)}
            onScrollTop={scrollMainTop}
            onNotify={notify}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white px-3 py-2 text-center text-[11px] font-medium text-slate-400">
        {isWebApp
          ? 'RoleScout for LinkedIn · Standalone Web App (no extension required)'
          : 'RoleScout for LinkedIn · v1.0'}
      </footer>

      {/* Toast */}
      {toast && (
        <div className="pointer-events-none fixed right-3 bottom-10 left-3 z-50 flex justify-center">
          <div className="rounded-lg bg-slate-900 px-3 py-1.5 text-[11.5px] font-medium text-white shadow-lg">
            {toast}
          </div>
        </div>
      )}
    </div>
  );
}
