import { getSettings, saveSettings } from "../lib/storage.js";

const els = {
  form: document.getElementById("optionsForm"),
  demoMode: document.getElementById("optDemoMode"),
  floatingTrigger: document.getElementById("optFloatingTrigger"),
  surroundingContext: document.getElementById("optSurroundingContext"),
  llmProvider: document.getElementById("optLlmProvider"),
  geminiKey: document.getElementById("optGeminiKey"),
  geminiModel: document.getElementById("optGeminiModel"),
  openaiKey: document.getElementById("optOpenaiKey"),
  openaiModel: document.getElementById("optOpenaiModel"),
  openaiBaseUrl: document.getElementById("optOpenaiBaseUrl"),
  searchProvider: document.getElementById("optSearchProvider"),
  tavilyKey: document.getElementById("optTavilyKey"),
  serperKey: document.getElementById("optSerperKey"),
  googleCseKey: document.getElementById("optGoogleCseKey"),
  googleCseCx: document.getElementById("optGoogleCseCx"),
  geminiFields: document.getElementById("optGeminiFields"),
  openaiFields: document.getElementById("optOpenaiFields"),
  tavilyFields: document.getElementById("optTavilyFields"),
  serperFields: document.getElementById("optSerperFields"),
  googleCseFields: document.getElementById("optGoogleCseFields"),
  status: document.getElementById("optStatus"),
  testBtn: document.getElementById("optTestBtn")
};

function syncSubfields() {
  const llm = els.llmProvider.value;
  els.geminiFields.classList.toggle("hidden", llm !== "gemini");
  els.openaiFields.classList.toggle("hidden", llm !== "openai");

  const search = els.searchProvider.value;
  els.tavilyFields.classList.toggle("hidden", search !== "tavily");
  els.serperFields.classList.toggle("hidden", search !== "serper");
  els.googleCseFields.classList.toggle("hidden", search !== "google_cse");
}

function collectValues() {
  return {
    demoMode: els.demoMode.checked,
    floatingTriggerEnabled: els.floatingTrigger.checked,
    includeSurroundingContext: els.surroundingContext.checked,
    llmProvider: els.llmProvider.value,
    geminiApiKey: els.geminiKey.value.trim(),
    geminiModel: els.geminiModel.value.trim() || "gemini-2.5-flash",
    openaiApiKey: els.openaiKey.value.trim(),
    openaiModel: els.openaiModel.value.trim() || "gpt-4o-mini",
    openaiBaseUrl: els.openaiBaseUrl.value.trim() || "https://api.openai.com/v1",
    searchProvider: els.searchProvider.value,
    tavilyApiKey: els.tavilyKey.value.trim(),
    serperApiKey: els.serperKey.value.trim(),
    googleCseApiKey: els.googleCseKey.value.trim(),
    googleCseCx: els.googleCseCx.value.trim()
  };
}

function showStatus(ok, lines) {
  els.status.className = `status-banner ${ok ? "ok" : "fail"}`;
  els.status.innerHTML = "";
  for (const text of lines) {
    const div = document.createElement("div");
    div.textContent = text;
    els.status.appendChild(div);
  }
  els.status.classList.remove("hidden");
}

async function init() {
  const settings = await getSettings();
  els.demoMode.checked = Boolean(settings.demoMode);
  els.floatingTrigger.checked = Boolean(settings.floatingTriggerEnabled);
  els.surroundingContext.checked = Boolean(settings.includeSurroundingContext);
  els.llmProvider.value = settings.llmProvider || "gemini";
  els.geminiKey.value = settings.geminiApiKey || "";
  els.geminiModel.value = settings.geminiModel || "gemini-2.5-flash";
  els.openaiKey.value = settings.openaiApiKey || "";
  els.openaiModel.value = settings.openaiModel || "gpt-4o-mini";
  els.openaiBaseUrl.value = settings.openaiBaseUrl || "https://api.openai.com/v1";
  els.searchProvider.value = settings.searchProvider || "gemini_grounding";
  els.tavilyKey.value = settings.tavilyApiKey || "";
  els.serperKey.value = settings.serperApiKey || "";
  els.googleCseKey.value = settings.googleCseApiKey || "";
  els.googleCseCx.value = settings.googleCseCx || "";

  syncSubfields();

  els.llmProvider.addEventListener("change", syncSubfields);
  els.searchProvider.addEventListener("change", syncSubfields);

  els.testBtn.addEventListener("click", () => {
    const candidate = collectValues();
    els.testBtn.disabled = true;
    els.testBtn.textContent = "Testing...";

    chrome.runtime.sendMessage(
      { type: "TEST_CONNECTIONS", settings: candidate },
      (resp) => {
        els.testBtn.disabled = false;
        els.testBtn.textContent = "Test Connections";
        if (!resp?.results) {
          showStatus(false, ["Could not reach ContextLens background service worker."]);
          return;
        }
        const { llm, search } = resp.results;
        showStatus(resp.ok, [
          `${llm.ok ? "✓" : "✕"} LLM: ${llm.message}`,
          `${search.ok ? "✓" : "✕"} Search: ${search.message}`
        ]);
      }
    );
  });

  els.form.addEventListener("submit", async (e) => {
    e.preventDefault();
    await saveSettings(collectValues());
    showStatus(true, ["Settings saved locally to chrome.storage.local."]);
  });
}

init();
