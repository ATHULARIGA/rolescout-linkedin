import { enrichProfile, testProviderKey } from './lib/enrichment';
import type { WorkerRequest, WorkerResponse } from './lib/types';

chrome.runtime.onInstalled.addListener(() => {
  if (chrome.sidePanel?.setPanelBehavior) {
    // Keep popup as default on toolbar click; users can pin Side Panel via the header button.
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {});
  }
});

chrome.runtime.onMessage.addListener(
  (
    message: WorkerRequest,
    _sender,
    sendResponse: (response: WorkerResponse) => void,
  ) => {
    if (!message || typeof message !== 'object' || !('type' in message)) {
      return false;
    }

    if (message.type === 'ENRICH_PROFILE') {
      enrichProfile(
        message.profile,
        message.provider,
        message.apiKey,
        message.revealPersonalEmails,
      )
        .then((data) => sendResponse({ ok: true, data }))
        .catch((err: unknown) =>
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : 'Enrichment request failed.',
          }),
        );
      return true;
    }

    if (message.type === 'TEST_PROVIDER_KEY') {
      testProviderKey(message.provider, message.apiKey)
        .then((data) => sendResponse({ ok: true, data }))
        .catch((err: unknown) =>
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : 'Key verification failed.',
          }),
        );
      return true;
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

    return false;
  },
);
