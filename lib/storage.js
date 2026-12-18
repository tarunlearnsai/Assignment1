export const STORAGE_KEYS = {
  SETTINGS: "contextlens_settings",
  STATE: "contextlens_state",
  PINNED: "contextlens_pinned"
};

export const DEFAULT_SETTINGS = {
  demoMode: true,
  floatingTriggerEnabled: true,
  includeSurroundingContext: true,
  llmProvider: "gemini", // "gemini" | "openai"
  geminiApiKey: "",
  geminiModel: "gemini-2.5-flash",
  openaiApiKey: "",
  openaiModel: "gpt-4o-mini",
  openaiBaseUrl: "https://api.openai.com/v1",
  searchProvider: "gemini_grounding", // "gemini_grounding" | "tavily" | "serper" | "google_cse"
  tavilyApiKey: "",
  serperApiKey: "",
  googleCseApiKey: "",
  googleCseCx: "",
  maxResultsPerQuery: 4
};

export const INITIAL_STATE = {
  status: "idle", // "idle" | "running" | "done" | "error"
  stage: null, // "searching" | "clustering" | "summarizing"
  runId: null,
  selection: null,
  angle: "",
  result: null,
  error: null,
  updatedAt: 0
};

export async function getSettings() {
  const stored = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
  return { ...DEFAULT_SETTINGS, ...(stored[STORAGE_KEYS.SETTINGS] || {}) };
}

export async function saveSettings(partial) {
  const current = await getSettings();
  const next = { ...current, ...partial };
  await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: next });
  return next;
}

export async function getAnalysisState() {
  const stored = await chrome.storage.local.get(STORAGE_KEYS.STATE);
  return { ...INITIAL_STATE, ...(stored[STORAGE_KEYS.STATE] || {}) };
}

export async function setAnalysisState(partial) {
  const current = await getAnalysisState();
  const next = {
    ...current,
    ...partial,
    updatedAt: Date.now()
  };
  await chrome.storage.local.set({ [STORAGE_KEYS.STATE]: next });
  return next;
}

export async function resetAnalysisState() {
  const next = { ...INITIAL_STATE, updatedAt: Date.now() };
  await chrome.storage.local.set({ [STORAGE_KEYS.STATE]: next });
  return next;
}

export async function getPinnedAnalyses() {
  const stored = await chrome.storage.local.get(STORAGE_KEYS.PINNED);
  return Array.isArray(stored[STORAGE_KEYS.PINNED]) ? stored[STORAGE_KEYS.PINNED] : [];
}

export async function togglePinAnalysis(entry) {
  const pinned = await getPinnedAnalyses();
  const existingIdx = pinned.findIndex((item) => item.id === entry.id);

  if (existingIdx >= 0) {
    const updated = pinned.filter((item) => item.id !== entry.id);
    await chrome.storage.local.set({ [STORAGE_KEYS.PINNED]: updated });
    return { pinned: false, items: updated };
  }

  const record = {
    id: entry.id,
    savedAt: Date.now(),
    selection: entry.selection,
    angle: entry.angle || "",
    result: entry.result
  };
  const updated = [record, ...pinned].slice(0, 50);
  await chrome.storage.local.set({ [STORAGE_KEYS.PINNED]: updated });
  return { pinned: true, items: updated };
}

export async function removePinnedAnalysis(id) {
  const pinned = await getPinnedAnalyses();
  const updated = pinned.filter((item) => item.id !== id);
  await chrome.storage.local.set({ [STORAGE_KEYS.PINNED]: updated });
  return updated;
}
