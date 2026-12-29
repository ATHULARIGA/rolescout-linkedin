import type { WorkerRequest, WorkerResponse } from './lib/types';

const TAB_FILTER_PREFIX = 'rs_tab_filter_';

interface TabFilterEntry {
  maxHours: number;
  createdAt: number;
}

function tabFilterKey(tabId: number): string {
  return `${TAB_FILTER_PREFIX}${tabId}`;
}

async function setTabFilter(tabId: number, maxHours: number | null): Promise<void> {
  if (!chrome.storage?.session) return;
  const key = tabFilterKey(tabId);
  if (typeof maxHours === 'number' && Number.isFinite(maxHours) && maxHours > 0 && maxHours < 24) {
    const entry: TabFilterEntry = { maxHours, createdAt: Date.now() };
    await chrome.storage.session.set({ [key]: entry });
  } else {
    await chrome.storage.session.remove(key);
  }
}

async function getTabFilter(tabId: number): Promise<number | null> {
  if (!chrome.storage?.session) return null;
  const key = tabFilterKey(tabId);
  const result = await chrome.storage.session.get(key);
  const entry = result[key] as TabFilterEntry | undefined;
  if (!entry || typeof entry.maxHours !== 'number') return null;
  return entry.maxHours;
}

chrome.runtime.onInstalled.addListener(() => {
  if (chrome.sidePanel?.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {});
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage?.session?.remove(tabFilterKey(tabId)).catch(() => {});
});

chrome.runtime.onMessage.addListener(
  (
    message: WorkerRequest,
    sender,
    sendResponse: (response: WorkerResponse) => void,
  ) => {
    if (!message || typeof message !== 'object' || !('type' in message)) {
      return false;
    }

    if (message.type === 'OPEN_SIDE_PANEL') {
      if (!chrome.sidePanel?.open || !message.windowId) {
        sendResponse({ ok: false, error: 'Side Panel is unavailable in this browser.' });
        return false;
      }
      chrome.sidePanel
        .open({ windowId: message.windowId })
        .then(() => sendResponse({ ok: true }))
        .catch((err: unknown) =>
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : 'Could not open Side Panel.',
          }),
        );
      return true;
    }

    if (message.type === 'OPEN_FILTERED_TAB') {
      chrome.tabs
        .create({ url: message.url, active: message.active ?? true })
        .then(async (tab) => {
          if (tab.id !== undefined) {
            await setTabFilter(tab.id, message.maxHours ?? null).catch(() => {});
          }
          sendResponse({ ok: true, data: { tabId: tab.id } });
        })
        .catch((err: unknown) =>
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : 'Could not open tab.',
          }),
        );
      return true;
    }

    if (message.type === 'GET_TAB_FILTER') {
      const tabId = sender.tab?.id;
      if (tabId === undefined) {
        sendResponse({ ok: true, data: { maxHours: null } });
        return false;
      }
      getTabFilter(tabId)
        .then((maxHours) => sendResponse({ ok: true, data: { maxHours } }))
        .catch(() => sendResponse({ ok: true, data: { maxHours: null } }));
      return true;
    }

    if (message.type === 'CLEAR_TAB_FILTER') {
      const tabId = sender.tab?.id;
      if (tabId === undefined) {
        sendResponse({ ok: true });
        return false;
      }
      setTabFilter(tabId, null)
        .then(() => sendResponse({ ok: true }))
        .catch(() => sendResponse({ ok: true }));
      return true;
    }

    return false;
  },
);
