import {
  STORAGE_KEYS,
  getAnalysisState,
  getPinnedAnalyses,
  getSettings,
  removePinnedAnalysis,
  saveSettings,
  setAnalysisState,
  togglePinAnalysis
} from "../lib/storage.js";
import { analysisToMarkdown } from "../lib/markdown.js";

const SAMPLES = {
  ai: {
    text: "Generative AI coding assistants always double engineering velocity across every enterprise team within weeks of rollout, eliminating code review bottlenecks.",
    surroundingContext:
      "Enterprise leaders debating AI developer tools often cite dramatic early pilot velocity improvements alongside concerns over technical debt.",
    pageTitle: "Sample Passage: AI Engineering Productivity Claims",
    pageUrl: "https://example.com/ai-productivity-claim",
    domain: "example.com"
  },
  energy: {
    text: "Grid-scale lithium-iron-phosphate battery storage fell roughly 40% in turnkey cost over 18 months, accelerating utility-scale solar-plus-storage deployments.",
    surroundingContext:
      "Energy analysts note rapid manufacturing scale-up in LFP cells, though interconnection queues and transformer lead times remain constraints.",
    pageTitle: "Sample Passage: Grid-Scale Storage Cost Curves",
    pageUrl: "https://example.com/lfp-grid-storage",
    domain: "example.com"
  }
};

const els = {
  modeBadgeBtn: document.getElementById("modeBadgeBtn"),
  modeBadgeLabel: document.getElementById("modeBadgeLabel"),
  savedDrawerBtn: document.getElementById("savedDrawerBtn"),
  savedCountBadge: document.getElementById("savedCountBadge"),
  settingsBtn: document.getElementById("settingsBtn"),

  emptyState: document.getElementById("emptyState"),
  manualPasteForm: document.getElementById("manualPasteForm"),
  manualPasteInput: document.getElementById("manualPasteInput"),

  analysisView: document.getElementById("analysisView"),
  quoteDomain: document.getElementById("quoteDomain"),
  quoteSourceLink: document.getElementById("quoteSourceLink"),
  quoteText: document.getElementById("quoteText"),
  quoteExpandBtn: document.getElementById("quoteExpandBtn"),
  activeAngleRow: document.getElementById("activeAngleRow"),
  activeAngleValue: document.getElementById("activeAngleValue"),

  copyBriefBtn: document.getElementById("copyBriefBtn"),
  copyBriefLabel: document.getElementById("copyBriefLabel"),
  angleToggleBtn: document.getElementById("angleToggleBtn"),
  anglePopover: document.getElementById("anglePopover"),
  customAngleForm: document.getElementById("customAngleForm"),
  customAngleInput: document.getElementById("customAngleInput"),
  pinBtn: document.getElementById("pinBtn"),
  pinBtnLabel: document.getElementById("pinBtnLabel"),
  clearBtn: document.getElementById("clearBtn"),

  loadingState: document.getElementById("loadingState"),
  errorState: document.getElementById("errorState"),
  errorMessage: document.getElementById("errorMessage"),
  retryBtn: document.getElementById("retryBtn"),
  errorOpenSettingsBtn: document.getElementById("errorOpenSettingsBtn"),

  resultsContainer: document.getElementById("resultsContainer"),
  metaStats: document.getElementById("metaStats"),
  overallSummary: document.getElementById("overallSummary"),
  groupsList: document.getElementById("groupsList"),
  ideasSection: document.getElementById("ideasSection"),
  ideasList: document.getElementById("ideasList"),

  savedDrawer: document.getElementById("savedDrawer"),
  closeSavedBtn: document.getElementById("closeSavedBtn"),
  savedList: document.getElementById("savedList"),

  settingsDrawer: document.getElementById("settingsDrawer"),
  closeSettingsBtn: document.getElementById("closeSettingsBtn"),
  settingsForm: document.getElementById("settingsForm"),
  settingDemoMode: document.getElementById("settingDemoMode"),
  settingFloatingTrigger: document.getElementById("settingFloatingTrigger"),
  settingSurroundingContext: document.getElementById("settingSurroundingContext"),
  settingLlmProvider: document.getElementById("settingLlmProvider"),
  settingGeminiKey: document.getElementById("settingGeminiKey"),
  settingGeminiModel: document.getElementById("settingGeminiModel"),
  settingOpenaiKey: document.getElementById("settingOpenaiKey"),
  settingOpenaiModel: document.getElementById("settingOpenaiModel"),
  settingOpenaiBaseUrl: document.getElementById("settingOpenaiBaseUrl"),
  settingSearchProvider: document.getElementById("settingSearchProvider"),
  settingTavilyKey: document.getElementById("settingTavilyKey"),
  settingSerperKey: document.getElementById("settingSerperKey"),
  settingGoogleCseKey: document.getElementById("settingGoogleCseKey"),
  settingGoogleCseCx: document.getElementById("settingGoogleCseCx"),
  geminiFields: document.getElementById("geminiFields"),
  openaiFields: document.getElementById("openaiFields"),
  tavilyFields: document.getElementById("tavilyFields"),
  serperFields: document.getElementById("serperFields"),
  googleCseFields: document.getElementById("googleCseFields"),
  testResultBox: document.getElementById("testResultBox"),
  testConnectionBtn: document.getElementById("testConnectionBtn")
};

let currentState = null;
let currentSettings = null;
let pinnedItems = [];
let activeFilter = "all";
let quoteExpanded = false;

function getDomain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "webpage";
  }
}

function sendRuntimeMessage(payload) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(payload, (resp) => {
      void chrome.runtime.lastError;
      resolve(resp);
    });
  });
}

function renderModeBadge(settings) {
  if (!settings) return;
  if (settings.demoMode) {
    els.modeBadgeBtn.classList.remove("live");
    els.modeBadgeLabel.textContent = "Demo Mode";
  } else {
    els.modeBadgeBtn.classList.add("live");
    const llmName = settings.llmProvider === "openai" ? "OpenAI" : "Gemini";
    els.modeBadgeLabel.textContent = `Live · ${llmName}`;
  }
}

function renderSavedBadge(items) {
  const count = items.length;
  els.savedCountBadge.textContent = String(count);
  els.savedCountBadge.classList.toggle("hidden", count === 0);
}

function updatePinButtonState() {
  const currentId = currentState?.result?.id || currentState?.runId;
  const isPinned = Boolean(currentId && pinnedItems.some((item) => item.id === currentId));
  els.pinBtn.classList.toggle("active", isPinned);
  els.pinBtnLabel.textContent = isPinned ? "Pinned" : "Pin";
}

function renderStages(activeStage) {
  const order = ["searching", "clustering", "summarizing"];
  const activeIdx = order.indexOf(activeStage);
  const stepEls = els.loadingState.querySelectorAll(".stage-step");

  stepEls.forEach((stepEl) => {
    const stageName = stepEl.getAttribute("data-stage");
    const idx = order.indexOf(stageName);
    stepEl.classList.remove("active", "done");
    if (idx < activeIdx) {
      stepEl.classList.add("done");
    } else if (idx === activeIdx) {
      stepEl.classList.add("active");
    }
  });
}

function verdictClass(verdict = "") {
  const v = verdict.toLowerCase();
  if (v.includes("supported") && !v.includes("un")) return "verdict-supported";
  if (v.includes("misleading")) return "verdict-misleading";
  if (v.includes("unverified")) return "verdict-unverified";
  return "verdict-mixed";
}

function createChevronSvg() {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "16");
  svg.setAttribute("height", "16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("class", "chevron");

  const poly = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
  poly.setAttribute("points", "6 9 12 15 18 9");
  svg.appendChild(poly);
  return svg;
}

function renderGroups(groups = []) {
  els.groupsList.innerHTML = "";

  const visibleGroups =
    activeFilter === "all"
      ? groups
      : activeFilter === "ideas"
      ? []
      : groups.filter((g) => g.type === activeFilter);

  for (const group of visibleGroups) {
    const card = document.createElement("article");
    card.className = "group-card";

    const headerBtn = document.createElement("button");
    headerBtn.type = "button";
    headerBtn.className = "group-header";

    const topRow = document.createElement("div");
    topRow.className = "group-top-row";

    const badgesWrap = document.createElement("div");
    badgesWrap.className = "group-badges";

    const typeBadge = document.createElement("span");
    typeBadge.className = `badge badge-${group.type}`;
    typeBadge.textContent = group.badge || group.type;
    badgesWrap.appendChild(typeBadge);

    if (group.verdict) {
      const verdictPill = document.createElement("span");
      verdictPill.className = `verdict-pill ${verdictClass(group.verdict)}`;
      verdictPill.textContent = group.verdict;
      badgesWrap.appendChild(verdictPill);
    }

    const confTag = document.createElement("span");
    confTag.className = "confidence-tag";
    confTag.textContent = group.confidence ? `${group.confidence} conf.` : "";

    topRow.appendChild(badgesWrap);
    topRow.appendChild(confTag);

    const titleRow = document.createElement("div");
    titleRow.className = "group-title-row";

    const titleEl = document.createElement("h3");
    titleEl.className = "group-title";
    titleEl.textContent = group.title;

    titleRow.appendChild(titleEl);
    titleRow.appendChild(createChevronSvg());

    headerBtn.appendChild(topRow);
    headerBtn.appendChild(titleRow);

    headerBtn.addEventListener("click", () => {
      card.classList.toggle("collapsed");
    });

    const body = document.createElement("div");
    body.className = "group-body";

    if (group.summary) {
      const summaryP = document.createElement("p");
      summaryP.className = "group-summary";
      summaryP.textContent = group.summary;
      body.appendChild(summaryP);
    }

    if (Array.isArray(group.keyPoints) && group.keyPoints.length > 0) {
      const ul = document.createElement("ul");
      ul.className = "key-points";
      for (const point of group.keyPoints) {
        const li = document.createElement("li");
        li.textContent = point;
        ul.appendChild(li);
      }
      body.appendChild(ul);
    }

    if (Array.isArray(group.sources) && group.sources.length > 0) {
      const sourcesWrap = document.createElement("div");
      sourcesWrap.className = "sources-wrap";

      for (const src of group.sources) {
        if (!src?.url) continue;
        const link = document.createElement("a");
        link.className = "source-chip";
        link.href = src.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.title = src.title || src.url;

        const titleSpan = document.createElement("span");
        titleSpan.className = "source-chip-title";
        titleSpan.textContent = src.title || src.domain || "Source";

        const domainSpan = document.createElement("span");
        domainSpan.className = "source-chip-domain";
        domainSpan.textContent = src.domain || getDomain(src.url);

        link.appendChild(titleSpan);
        link.appendChild(domainSpan);
        sourcesWrap.appendChild(link);
      }
      body.appendChild(sourcesWrap);
    }

    card.appendChild(headerBtn);
    card.appendChild(body);
    els.groupsList.appendChild(card);
  }
}

function renderIdeas(ideas = []) {
  els.ideasList.innerHTML = "";
  const showIdeas = (activeFilter === "all" || activeFilter === "ideas") && ideas.length > 0;
  els.ideasSection.classList.toggle("hidden", !showIdeas);
  if (!showIdeas) return;

  for (const idea of ideas) {
    const card = document.createElement("div");
    card.className = "idea-card";

    const top = document.createElement("div");
    top.className = "idea-top";

    const cat = document.createElement("span");
    cat.className = "idea-category";
    cat.textContent = idea.category || "Idea";

    const exploreBtn = document.createElement("button");
    exploreBtn.type = "button";
    exploreBtn.className = "idea-explore-btn";
    exploreBtn.textContent = "Explore angle →";
    exploreBtn.addEventListener("click", () => {
      if (!currentState?.selection) return;
      sendRuntimeMessage({
        type: "RERUN_ANALYSIS",
        selection: currentState.selection,
        angle: `${idea.category}: ${idea.title}`
      });
    });

    top.appendChild(cat);
    top.appendChild(exploreBtn);

    const title = document.createElement("div");
    title.className = "idea-title";
    title.textContent = idea.title;

    const desc = document.createElement("p");
    desc.className = "idea-desc";
    desc.textContent = idea.description;

    card.appendChild(top);
    card.appendChild(title);
    card.appendChild(desc);
    els.ideasList.appendChild(card);
  }
}

function renderFilterPills() {
  document.querySelectorAll(".filter-pill").forEach((pill) => {
    const f = pill.getAttribute("data-filter");
    pill.classList.toggle("active", f === activeFilter);
  });
}

function renderState(state) {
  currentState = state;

  if (!state || state.status === "idle" || !state.selection?.text) {
    els.emptyState.classList.remove("hidden");
    els.analysisView.classList.add("hidden");
    return;
  }

  els.emptyState.classList.add("hidden");
  els.analysisView.classList.remove("hidden");

  // Quote Card
  const sel = state.selection;
  els.quoteDomain.textContent = sel.domain || getDomain(sel.pageUrl) || "note";

  if (sel.pageUrl && /^https?:\/\//i.test(sel.pageUrl)) {
    els.quoteSourceLink.href = sel.pageUrl;
    els.quoteSourceLink.textContent = sel.pageTitle || sel.pageUrl;
    els.quoteSourceLink.classList.remove("hidden");
  } else {
    els.quoteSourceLink.removeAttribute("href");
    els.quoteSourceLink.textContent = sel.pageTitle || "Direct passage";
  }

  els.quoteText.textContent = sel.text;
  const isLong = sel.text.length > 210;
  els.quoteExpandBtn.classList.toggle("hidden", !isLong);
  els.quoteText.classList.toggle("clamped", isLong && !quoteExpanded);
  els.quoteExpandBtn.textContent = quoteExpanded ? "Show less" : "Show full quote";

  if (state.angle) {
    els.activeAngleRow.classList.remove("hidden");
    els.activeAngleValue.textContent = state.angle;
  } else {
    els.activeAngleRow.classList.add("hidden");
  }

  // Sub-views
  els.loadingState.classList.toggle("hidden", state.status !== "running");
  els.errorState.classList.toggle("hidden", state.status !== "error");
  els.resultsContainer.classList.toggle("hidden", state.status !== "done");

  if (state.status === "running") {
    renderStages(state.stage || "searching");
  }

  if (state.status === "error") {
    els.errorMessage.textContent = state.error || "Unknown error.";
  }

  if (state.status === "done" && state.result) {
    const res = state.result;
    els.overallSummary.textContent = res.overallSummary || "";
    const parts = [];
    if (res.sourceCount) parts.push(`${res.sourceCount} sources`);
    if (res.providerUsed) parts.push(res.providerUsed);
    els.metaStats.textContent = parts.join(" · ");

    renderFilterPills();
    renderGroups(res.groups || []);
    renderIdeas(res.ideas || []);
  }

  updatePinButtonState();
}

function renderSavedDrawer() {
  els.savedList.innerHTML = "";
  if (pinnedItems.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-saved";
    empty.textContent = "No pinned research yet. Click Pin on any analysis to keep it here.";
    els.savedList.appendChild(empty);
    return;
  }

  for (const item of pinnedItems) {
    const card = document.createElement("div");
    card.className = "saved-card";

    const quote = document.createElement("div");
    quote.className = "saved-quote";
    quote.textContent = `"${item.selection?.text || ""}"`;

    const meta = document.createElement("div");
    meta.className = "saved-meta";
    const domain = document.createElement("span");
    domain.textContent = item.selection?.domain || "passage";
    const date = document.createElement("span");
    date.textContent = new Date(item.savedAt).toLocaleDateString();
    meta.appendChild(domain);
    meta.appendChild(date);

    const actions = document.createElement("div");
    actions.className = "saved-actions";

    const openBtn = document.createElement("button");
    openBtn.type = "button";
    openBtn.className = "primary-btn small";
    openBtn.textContent = "Open";
    openBtn.addEventListener("click", async () => {
      await setAnalysisState({
        status: "done",
        stage: null,
        runId: item.id,
        selection: item.selection,
        angle: item.angle || "",
        result: item.result,
        error: null
      });
      closeDrawers();
    });

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "secondary-btn small";
    copyBtn.textContent = "Copy MD";
    copyBtn.addEventListener("click", async () => {
      const md = analysisToMarkdown(item);
      await navigator.clipboard.writeText(md);
      copyBtn.textContent = "Copied!";
      setTimeout(() => {
        copyBtn.textContent = "Copy MD";
      }, 1200);
    });

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "secondary-btn small";
    removeBtn.textContent = "Remove";
    removeBtn.addEventListener("click", async () => {
      pinnedItems = await removePinnedAnalysis(item.id);
      renderSavedBadge(pinnedItems);
      renderSavedDrawer();
      updatePinButtonState();
    });

    actions.appendChild(openBtn);
    actions.appendChild(copyBtn);
    actions.appendChild(removeBtn);

    card.appendChild(quote);
    card.appendChild(meta);
    card.appendChild(actions);
    els.savedList.appendChild(card);
  }
}

function syncProviderSubfields() {
  const llm = els.settingLlmProvider.value;
  els.geminiFields.classList.toggle("hidden", llm !== "gemini");
  els.openaiFields.classList.toggle("hidden", llm !== "openai");

  const search = els.settingSearchProvider.value;
  els.tavilyFields.classList.toggle("hidden", search !== "tavily");
  els.serperFields.classList.toggle("hidden", search !== "serper");
  els.googleCseFields.classList.toggle("hidden", search !== "google_cse");
}

function populateSettingsForm(settings) {
  els.settingDemoMode.checked = Boolean(settings.demoMode);
  els.settingFloatingTrigger.checked = Boolean(settings.floatingTriggerEnabled);
  els.settingSurroundingContext.checked = Boolean(settings.includeSurroundingContext);

  els.settingLlmProvider.value = settings.llmProvider || "gemini";
  els.settingGeminiKey.value = settings.geminiApiKey || "";
  els.settingGeminiModel.value = settings.geminiModel || "gemini-2.5-flash";
  els.settingOpenaiKey.value = settings.openaiApiKey || "";
  els.settingOpenaiModel.value = settings.openaiModel || "gpt-4o-mini";
  els.settingOpenaiBaseUrl.value = settings.openaiBaseUrl || "https://api.openai.com/v1";

  els.settingSearchProvider.value = settings.searchProvider || "gemini_grounding";
  els.settingTavilyKey.value = settings.tavilyApiKey || "";
  els.settingSerperKey.value = settings.serperApiKey || "";
  els.settingGoogleCseKey.value = settings.googleCseApiKey || "";
  els.settingGoogleCseCx.value = settings.googleCseCx || "";

  els.testResultBox.classList.add("hidden");
  syncProviderSubfields();
}

function collectSettingsFormValues() {
  return {
    demoMode: els.settingDemoMode.checked,
    floatingTriggerEnabled: els.settingFloatingTrigger.checked,
    includeSurroundingContext: els.settingSurroundingContext.checked,
    llmProvider: els.settingLlmProvider.value,
    geminiApiKey: els.settingGeminiKey.value.trim(),
    geminiModel: els.settingGeminiModel.value.trim() || "gemini-2.5-flash",
    openaiApiKey: els.settingOpenaiKey.value.trim(),
    openaiModel: els.settingOpenaiModel.value.trim() || "gpt-4o-mini",
    openaiBaseUrl: els.settingOpenaiBaseUrl.value.trim() || "https://api.openai.com/v1",
    searchProvider: els.settingSearchProvider.value,
    tavilyApiKey: els.settingTavilyKey.value.trim(),
    serperApiKey: els.settingSerperKey.value.trim(),
    googleCseApiKey: els.settingGoogleCseKey.value.trim(),
    googleCseCx: els.settingGoogleCseCx.value.trim()
  };
}

function openDrawer(drawerEl) {
  closeDrawers();
  drawerEl.classList.remove("hidden");
  drawerEl.setAttribute("aria-hidden", "false");
}

function closeDrawers() {
  els.savedDrawer.classList.add("hidden");
  els.savedDrawer.setAttribute("aria-hidden", "true");
  els.settingsDrawer.classList.add("hidden");
  els.settingsDrawer.setAttribute("aria-hidden", "true");
}

function attachEventListeners() {
  // Sample analysis buttons
  document.querySelectorAll(".sample-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-sample");
      const sample = SAMPLES[key];
      if (!sample) return;
      activeFilter = "all";
      quoteExpanded = false;
      sendRuntimeMessage({ type: "TRIGGER_ANALYSIS", selection: sample });
    });
  });

  // Manual paste form
  els.manualPasteForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = els.manualPasteInput.value.trim();
    if (!text) return;
    activeFilter = "all";
    quoteExpanded = false;
    els.manualPasteInput.value = "";
    sendRuntimeMessage({
      type: "TRIGGER_ANALYSIS",
      selection: {
        text,
        surroundingContext: "",
        pageTitle: "Pasted Passage",
        pageUrl: "",
        domain: "direct-input"
      }
    });
  });

  // Quote expand toggle
  els.quoteExpandBtn.addEventListener("click", () => {
    quoteExpanded = !quoteExpanded;
    renderState(currentState);
  });

  // Copy Markdown Brief
  els.copyBriefBtn.addEventListener("click", async () => {
    if (!currentState?.result) return;
    const md = analysisToMarkdown(currentState);
    await navigator.clipboard.writeText(md);
    els.copyBriefLabel.textContent = "Copied!";
    setTimeout(() => {
      els.copyBriefLabel.textContent = "Copy Brief";
    }, 1400);
  });

  // Angle popover
  els.angleToggleBtn.addEventListener("click", () => {
    els.anglePopover.classList.toggle("hidden");
  });

  document.querySelectorAll(".preset-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      if (!currentState?.selection) return;
      const angle = chip.getAttribute("data-angle") || "";
      els.anglePopover.classList.add("hidden");
      sendRuntimeMessage({
        type: "RERUN_ANALYSIS",
        selection: currentState.selection,
        angle
      });
    });
  });

  els.customAngleForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!currentState?.selection) return;
    const angle = els.customAngleInput.value.trim();
    els.customAngleInput.value = "";
    els.anglePopover.classList.add("hidden");
    sendRuntimeMessage({
      type: "RERUN_ANALYSIS",
      selection: currentState.selection,
      angle
    });
  });

  // Pin / Save
  els.pinBtn.addEventListener("click", async () => {
    if (!currentState?.result) return;
    const id = currentState.result.id || currentState.runId;
    const res = await togglePinAnalysis({
      id,
      selection: currentState.selection,
      angle: currentState.angle,
      result: currentState.result
    });
    pinnedItems = res.items;
    renderSavedBadge(pinnedItems);
    updatePinButtonState();
  });

  // Clear
  els.clearBtn.addEventListener("click", () => {
    els.anglePopover.classList.add("hidden");
    activeFilter = "all";
    quoteExpanded = false;
    sendRuntimeMessage({ type: "CLEAR_ANALYSIS" });
  });

  // Error actions
  els.retryBtn.addEventListener("click", () => {
    if (!currentState?.selection) return;
    sendRuntimeMessage({
      type: "RERUN_ANALYSIS",
      selection: currentState.selection,
      angle: currentState.angle || ""
    });
  });

  els.errorOpenSettingsBtn.addEventListener("click", () => {
    populateSettingsForm(currentSettings);
    openDrawer(els.settingsDrawer);
  });

  // Filter pills
  document.querySelectorAll(".filter-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      activeFilter = pill.getAttribute("data-filter") || "all";
      renderFilterPills();
      if (currentState?.result) {
        renderGroups(currentState.result.groups || []);
        renderIdeas(currentState.result.ideas || []);
      }
    });
  });

  // Drawers
  els.savedDrawerBtn.addEventListener("click", () => {
    renderSavedDrawer();
    openDrawer(els.savedDrawer);
  });
  els.closeSavedBtn.addEventListener("click", closeDrawers);

  const openSettings = () => {
    populateSettingsForm(currentSettings);
    openDrawer(els.settingsDrawer);
  };
  els.settingsBtn.addEventListener("click", openSettings);
  els.modeBadgeBtn.addEventListener("click", openSettings);
  els.closeSettingsBtn.addEventListener("click", closeDrawers);

  // Provider subfield toggling & key reveal
  els.settingLlmProvider.addEventListener("change", syncProviderSubfields);
  els.settingSearchProvider.addEventListener("change", syncProviderSubfields);

  document.querySelectorAll(".reveal-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = btn.getAttribute("data-target");
      const input = document.getElementById(targetId);
      if (!input) return;
      const isHidden = input.type === "password";
      input.type = isHidden ? "text" : "password";
      btn.textContent = isHidden ? "Hide" : "Show";
    });
  });

  // Test Connections
  els.testConnectionBtn.addEventListener("click", async () => {
    const candidate = collectSettingsFormValues();
    els.testConnectionBtn.disabled = true;
    els.testConnectionBtn.textContent = "Testing...";
    els.testResultBox.className = "test-result";
    els.testResultBox.textContent = "Validating provider connections...";
    els.testResultBox.classList.remove("hidden");

    const resp = await sendRuntimeMessage({
      type: "TEST_CONNECTIONS",
      settings: candidate
    });

    els.testConnectionBtn.disabled = false;
    els.testConnectionBtn.textContent = "Test Keys";

    if (!resp?.results) {
      els.testResultBox.className = "test-result fail";
      els.testResultBox.textContent = "Failed to run connection test.";
      return;
    }

    const { llm, search } = resp.results;
    els.testResultBox.className = `test-result ${resp.ok ? "ok" : "fail"}`;
    els.testResultBox.innerHTML = "";

    const line1 = document.createElement("div");
    line1.textContent = `${llm.ok ? "✓" : "✕"} LLM: ${llm.message}`;
    const line2 = document.createElement("div");
    line2.textContent = `${search.ok ? "✓" : "✕"} Search: ${search.message}`;

    els.testResultBox.appendChild(line1);
    els.testResultBox.appendChild(line2);
  });

  // Save Settings
  els.settingsForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const values = collectSettingsFormValues();
    currentSettings = await saveSettings(values);
    renderModeBadge(currentSettings);
    closeDrawers();
  });
}

async function init() {
  attachEventListeners();

  const [settings, state, pinned] = await Promise.all([
    getSettings(),
    getAnalysisState(),
    getPinnedAnalyses()
  ]);

  currentSettings = settings;
  pinnedItems = pinned;

  renderModeBadge(currentSettings);
  renderSavedBadge(pinnedItems);
  renderState(state);

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local") return;

    if (changes[STORAGE_KEYS.STATE]?.newValue) {
      const nextState = changes[STORAGE_KEYS.STATE].newValue;
      if (nextState.runId !== currentState?.runId) {
        activeFilter = "all";
        quoteExpanded = false;
        els.anglePopover.classList.add("hidden");
      }
      renderState(nextState);
    }

    if (changes[STORAGE_KEYS.SETTINGS]?.newValue) {
      currentSettings = changes[STORAGE_KEYS.SETTINGS].newValue;
      renderModeBadge(currentSettings);
    }

    if (changes[STORAGE_KEYS.PINNED]?.newValue) {
      pinnedItems = changes[STORAGE_KEYS.PINNED].newValue;
      renderSavedBadge(pinnedItems);
      updatePinButtonState();
    }
  });
}

init();
