import { getSettings, setAnalysisState } from "./storage.js";
import { planSearchQueries, synthesizeClusters } from "./providers/llm-adapters.js";
import { runTargetedSearches } from "./providers/search-adapters.js";

let activeRunId = null;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getDomain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function createId() {
  return `cl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function runAnalysisPipeline(rawSelection, angle = "") {
  const settings = await getSettings();
  const runId = createId();
  activeRunId = runId;

  const selection = {
    text: (rawSelection?.text || "").trim(),
    surroundingContext: settings.includeSurroundingContext
      ? (rawSelection?.surroundingContext || "").trim()
      : "",
    pageTitle: (rawSelection?.pageTitle || "").trim(),
    pageUrl: (rawSelection?.pageUrl || "").trim(),
    domain: rawSelection?.domain || getDomain(rawSelection?.pageUrl || "")
  };

  if (!selection.text) {
    await setAnalysisState({
      status: "error",
      stage: null,
      runId,
      selection,
      angle,
      error: "No text was selected. Highlight a passage on the page and try again."
    });
    return;
  }

  try {
    // Stage 1: Searching
    await setAnalysisState({
      status: "running",
      stage: "searching",
      runId,
      selection,
      angle,
      result: null,
      error: null
    });

    const queries = await planSearchQueries({ selection, angle, settings });
    if (activeRunId !== runId) return;

    const sources = await runTargetedSearches({ selection, queries, settings });
    if (activeRunId !== runId) return;

    if (settings.demoMode) {
      await sleep(420);
      if (activeRunId !== runId) return;
    }

    // Stage 2: Clustering
    await setAnalysisState({
      status: "running",
      stage: "clustering",
      runId
    });

    if (settings.demoMode) {
      await sleep(420);
      if (activeRunId !== runId) return;
    }

    // Stage 3: Summarizing & Generating Ideas
    await setAnalysisState({
      status: "running",
      stage: "summarizing",
      runId
    });

    const result = await synthesizeClusters({ selection, angle, sources, settings });
    if (activeRunId !== runId) return;

    if (settings.demoMode) {
      await sleep(360);
      if (activeRunId !== runId) return;
    }

    await setAnalysisState({
      status: "done",
      stage: null,
      runId,
      selection,
      angle,
      result: {
        ...result,
        id: runId,
        queries,
        sourceCount: sources.length,
        analyzedAt: Date.now()
      },
      error: null
    });
  } catch (err) {
    if (activeRunId !== runId) return;
    await setAnalysisState({
      status: "error",
      stage: null,
      runId,
      selection,
      angle,
      error: err?.message || "Unexpected error while analyzing selection."
    });
  }
}
