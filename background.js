import {
  DEFAULT_SETTINGS,
  STORAGE_KEYS,
  getSettings,
  resetAnalysisState
} from "./lib/storage.js";
import { runAnalysisPipeline } from "./lib/pipeline.js";
import { testLlmConnection } from "./lib/providers/llm-adapters.js";
import { testSearchConnection } from "./lib/providers/search-adapters.js";

const MENU_ID = "analyze-with-contextlens";

function setupExtension() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: "Analyze with ContextLens",
      contexts: ["selection"]
    });
  });

  if (chrome.sidePanel?.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  setupExtension();
  const stored = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
  if (!stored[STORAGE_KEYS.SETTINGS]) {
    await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: DEFAULT_SETTINGS });
  }
});

chrome.runtime.onStartup.addListener(() => {
  setupExtension();
});

async function getEnrichedSelectionFromTab(tab, fallbackText) {
  const fallback = {
    text: (fallbackText || "").trim(),
    surroundingContext: "",
    pageTitle: tab?.title || "",
    pageUrl: tab?.url || ""
  };

  if (!tab?.id) return fallback;

  try {
    const response = await chrome.tabs.sendMessage(tab.id, { type: "GET_SELECTION_CONTEXT" });
    if (response?.text) {
      return {
        text: response.text,
        surroundingContext: response.surroundingContext || "",
        pageTitle: response.pageTitle || tab.title || "",
        pageUrl: response.pageUrl || tab.url || ""
      };
    }
  } catch {
    // Content script may not be injected on restricted pages or pre-existing tabs.
  }

  return fallback;
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID) return;

  // Must invoke sidePanel.open synchronously inside user gesture handler.
  if (tab?.id && chrome.sidePanel?.open) {
    chrome.sidePanel.open({ tabId: tab.id }).catch(() => {
      if (tab?.windowId) {
        chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
      }
    });
  } else if (tab?.windowId && chrome.sidePanel?.open) {
    chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
  }

  (async () => {
    const selection = await getEnrichedSelectionFromTab(tab, info.selectionText);
    await runAnalysisPipeline(selection);
  })();
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || !message.type) return false;

  if (message.type === "TRIGGER_ANALYSIS") {
    // Attempt to open side panel immediately when triggered from floating pill.
    let opened = true;
    if (sender?.tab?.id && chrome.sidePanel?.open) {
      chrome.sidePanel.open({ tabId: sender.tab.id }).catch(() => {
        opened = false;
      });
    }

    runAnalysisPipeline(message.selection, message.angle || "")
      .then(() => sendResponse({ ok: true, opened }))
      .catch((err) => sendResponse({ ok: false, error: err?.message || "Failed to analyze" }));
    return true;
  }

  if (message.type === "RERUN_ANALYSIS") {
    runAnalysisPipeline(message.selection, message.angle || "")
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: err?.message || "Failed to re-run" }));
    return true;
  }

  if (message.type === "CLEAR_ANALYSIS") {
    resetAnalysisState()
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: err?.message }));
    return true;
  }

  if (message.type === "TEST_CONNECTIONS") {
    (async () => {
      const base = await getSettings();
      const candidate = { ...base, ...(message.settings || {}) };
      const results = { llm: null, search: null };

      try {
        results.llm = { ok: true, message: await testLlmConnection(candidate) };
      } catch (err) {
        results.llm = { ok: false, message: err?.message || "LLM test failed" };
      }

      try {
        results.search = { ok: true, message: await testSearchConnection(candidate) };
      } catch (err) {
        results.search = { ok: false, message: err?.message || "Search test failed" };
      }

      sendResponse({ ok: results.llm.ok && results.search.ok, results });
    })();
    return true;
  }

  return false;
});
