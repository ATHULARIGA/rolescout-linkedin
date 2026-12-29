import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Moon, PanelRightOpen, Settings, Sun } from 'lucide-react';
import { FreshJobsTab } from './components/FreshJobsTab';
import { SearchTab } from './components/SearchTab';
import { SettingsModal } from './components/SettingsModal';
import { TemplatesTab } from './components/TemplatesTab';
import {
  downloadTextFile,
  exportBackupJson,
  loadAllState,
  resetDefaults,
  setStoreValue,
} from './lib/storage';
import type {
  ExtensionSettings,
  JobCategory,
  MainTab,
  MessageTemplate,
  SearchPreferences,
  StorageSchema,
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
    loadAllState().then(setState);
  }, []);

  const isDark = state?.settings.theme === 'dark';

  useEffect(() => {
    if (!state) return;
    document.documentElement.classList.toggle('dark', isDark);
    try {
      window.localStorage.setItem('rolescout:theme', isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage restrictions.
    }
  }, [state, isDark]);

  const handleToggleTheme = () => {
    setState((prev) => {
      if (!prev) return prev;
      const nextTheme: 'light' | 'dark' =
        prev.settings.theme === 'dark' ? 'light' : 'dark';
      const nextSettings: ExtensionSettings = {
        ...prev.settings,
        theme: nextTheme,
      };
      setStoreValue('settings', nextSettings);
      return { ...prev, settings: nextSettings };
    });
  };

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
          onSaveSettings={saveSettings}
          onExportBackup={handleExportBackup}
          onResetDefaults={handleResetDefaults}
          onClose={() => setShowSettings(false)}
        />
      </div>
    );
  }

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
            onClick={handleToggleTheme}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </button>

          {isPopup && (
            <button
              type="button"
              onClick={handleOpenSidePanel}
              title="Open in Chrome Side Panel"
              aria-label="Open in Chrome Side Panel"
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            >
              <PanelRightOpen className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowSettings(true)}
            title="Settings"
            aria-label="Settings"
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Primary Tabs */}
      <nav className="grid grid-cols-3 border-b border-slate-200 bg-white">
        {(
          [
            { id: 'search', label: 'Search' },
            { id: 'jobs', label: isWebApp ? 'Fresh Jobs' : 'Fresh' },
            { id: 'templates', label: 'Templates' },
          ] as Array<{ id: MainTab; label: string }>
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
            onSaveTemplates={saveTemplates}
            onNotify={notify}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white px-3 py-2 text-center text-[11px] font-medium text-slate-400">
        {isWebApp
          ? 'RoleScout for LinkedIn · Standalone Web App'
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
