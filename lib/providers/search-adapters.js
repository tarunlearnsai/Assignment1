import { generateMockSearchResults } from "./mock-data.js";

function extractDomain(urlString) {
  try {
    return new URL(urlString).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function normalizeResult(item, queryType, query) {
  const url = item.url || item.link || "";
  return {
    title: (item.title || extractDomain(url) || "Untitled source").trim(),
    url,
    domain: extractDomain(url),
    snippet: (item.snippet || item.content || "").trim(),
    queryType,
    query
  };
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 20000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      throw new Error(`HTTP ${response.status}: ${errorText.slice(0, 220) || response.statusText}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

const TavilySearchAdapter = {
  id: "tavily",
  name: "Tavily Search",
  async search(query, queryType, settings) {
    if (!settings.tavilyApiKey?.trim()) {
      throw new Error("Tavily API key is missing. Open Settings to configure it.");
    }
    const data = await fetchWithTimeout("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: settings.tavilyApiKey.trim(),
        query,
        search_depth: "basic",
        max_results: settings.maxResultsPerQuery || 4,
        include_answer: false
      })
    });

    const results = Array.isArray(data.results) ? data.results : [];
    return results
      .filter((r) => r.url)
      .map((r) => normalizeResult({ title: r.title, url: r.url, snippet: r.content }, queryType, query));
  },
  async test(settings) {
    await this.search("web research verification test", "supporting", {
      ...settings,
      maxResultsPerQuery: 1
    });
    return "Tavily Search connection verified.";
  }
};

const SerperSearchAdapter = {
  id: "serper",
  name: "Serper (Google Search)",
  async search(query, queryType, settings) {
    if (!settings.serperApiKey?.trim()) {
      throw new Error("Serper API key is missing. Open Settings to configure it.");
    }
    const data = await fetchWithTimeout("https://google.serper.dev/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-KEY": settings.serperApiKey.trim()
      },
      body: JSON.stringify({
        q: query,
        num: settings.maxResultsPerQuery || 4
      })
    });

    const organic = Array.isArray(data.organic) ? data.organic : [];
    return organic
      .filter((r) => r.link)
      .map((r) => normalizeResult({ title: r.title, url: r.link, snippet: r.snippet }, queryType, query));
  },
  async test(settings) {
    await this.search("ContextLens verification", "supporting", {
      ...settings,
      maxResultsPerQuery: 1
    });
    return "Serper Google Search connection verified.";
  }
};

const GoogleCseAdapter = {
  id: "google_cse",
  name: "Google Custom Search",
  async search(query, queryType, settings) {
    if (!settings.googleCseApiKey?.trim() || !settings.googleCseCx?.trim()) {
      throw new Error("Google CSE API key and Search Engine ID (cx) are required.");
    }
    const params = new URLSearchParams({
      key: settings.googleCseApiKey.trim(),
      cx: settings.googleCseCx.trim(),
      q: query,
      num: String(Math.min(settings.maxResultsPerQuery || 4, 10))
    });
    const data = await fetchWithTimeout(
      `https://www.googleapis.com/customsearch/v1?${params.toString()}`,
      { method: "GET" }
    );

    const items = Array.isArray(data.items) ? data.items : [];
    return items
      .filter((r) => r.link)
      .map((r) => normalizeResult({ title: r.title, url: r.link, snippet: r.snippet }, queryType, query));
  },
  async test(settings) {
    await this.search("research context", "supporting", {
      ...settings,
      maxResultsPerQuery: 1
    });
    return "Google Custom Search connection verified.";
  }
};

const GeminiGroundingSearchAdapter = {
  id: "gemini_grounding",
  name: "Gemini Google Search Grounding",
  async search(query, queryType, settings) {
    if (!settings.geminiApiKey?.trim()) {
      throw new Error("Gemini API key is required for Gemini Grounded Search.");
    }
    const model = settings.geminiModel?.trim() || "gemini-2.5-flash";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(settings.geminiApiKey.trim())}`;

    const data = await fetchWithTimeout(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `Search the web for: "${query}". Summarize the most relevant factual findings, dates, and perspectives concisely in 3 bullet points.`
              }
            ]
          }
        ],
        tools: [{ google_search: {} }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 500
        }
      })
    }, 28000);

    const candidate = data?.candidates?.[0];
    const summaryText =
      candidate?.content?.parts?.map((p) => p.text || "").join("\n").trim() || "";
    const chunks = candidate?.groundingMetadata?.groundingChunks || [];
    const results = [];

    for (const chunk of chunks) {
      if (chunk.web?.uri) {
        results.push(
          normalizeResult(
            {
              title: chunk.web.title || extractDomain(chunk.web.uri),
              url: chunk.web.uri,
              snippet: summaryText.slice(0, 320)
            },
            queryType,
            query
          )
        );
      }
    }

    if (results.length === 0 && summaryText) {
      results.push({
        title: `Grounded Web Summary (${queryType})`,
        url: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
        domain: "google.com",
        snippet: summaryText.slice(0, 420),
        queryType,
        query
      });
    }

    return results.slice(0, settings.maxResultsPerQuery || 4);
  },
  async test(settings) {
    await this.search("current global renewable energy share", "supporting", {
      ...settings,
      maxResultsPerQuery: 1
    });
    return "Gemini Google Search Grounding verified.";
  }
};

export const SEARCH_ADAPTERS = {
  tavily: TavilySearchAdapter,
  serper: SerperSearchAdapter,
  google_cse: GoogleCseAdapter,
  gemini_grounding: GeminiGroundingSearchAdapter
};

export async function runTargetedSearches({ selection, queries, settings }) {
  if (settings.demoMode) {
    return generateMockSearchResults(selection, queries);
  }

  const adapter = SEARCH_ADAPTERS[settings.searchProvider] || GeminiGroundingSearchAdapter;

  const jobs = [
    { query: queries.supporting, queryType: "supporting" },
    { query: queries.contrasting, queryType: "contrasting" },
    { query: queries.factCheck, queryType: "fact_check" }
  ];

  const settled = await Promise.allSettled(
    jobs.map((job) => adapter.search(job.query, job.queryType, settings))
  );

  const combined = [];
  const errors = [];
  for (const res of settled) {
    if (res.status === "fulfilled") {
      combined.push(...res.value);
    } else {
      errors.push(res.reason?.message || "Search failed");
    }
  }

  if (combined.length === 0 && errors.length > 0) {
    throw new Error(`Search failed (${adapter.name}): ${errors[0]}`);
  }

  // Deduplicate by URL while preserving first seen queryType
  const seen = new Set();
  const deduped = [];
  for (const item of combined) {
    const key = item.url || `${item.title}:${item.queryType}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(item);
  }

  return deduped;
}

export async function testSearchConnection(settings) {
  if (settings.demoMode) {
    return "Demo Mode is active (using simulated web search).";
  }
  const adapter = SEARCH_ADAPTERS[settings.searchProvider];
  if (!adapter) {
    throw new Error(`Unknown search provider: ${settings.searchProvider}`);
  }
  return adapter.test(settings);
}
