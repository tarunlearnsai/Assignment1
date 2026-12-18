import { extractTopicTerms, generateMockAnalysis } from "./mock-data.js";

function parseJsonSafe(rawText) {
  if (!rawText || typeof rawText !== "string") {
    throw new Error("Empty response from LLM provider.");
  }
  let cleaned = rawText.trim();
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error("LLM did not return valid JSON.");
  }
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 35000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw new Error(`HTTP ${response.status}: ${errText.slice(0, 260) || response.statusText}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

const GeminiLlmAdapter = {
  id: "gemini",
  name: "Google Gemini",
  async completeJson({ systemPrompt, userPrompt, settings, temperature = 0.25 }) {
    const apiKey = settings.geminiApiKey?.trim();
    if (!apiKey) {
      throw new Error("Gemini API key is missing. Add it in Settings or enable Demo Mode.");
    }
    const model = settings.geminiModel?.trim() || "gemini-2.5-flash";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const data = await fetchJsonWithTimeout(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemPrompt }]
        },
        contents: [
          {
            role: "user",
            parts: [{ text: userPrompt }]
          }
        ],
        generationConfig: {
          temperature,
          responseMimeType: "application/json"
        }
      })
    });

    const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
    return parseJsonSafe(text);
  },
  async test(settings) {
    const res = await this.completeJson({
      systemPrompt: "Respond strictly with JSON: {\"ok\": true}",
      userPrompt: "Ping",
      settings,
      temperature: 0
    });
    if (res && res.ok !== undefined) {
      return `Gemini (${settings.geminiModel || "gemini-2.5-flash"}) connected.`;
    }
    return "Gemini connection verified.";
  }
};

const OpenAiLlmAdapter = {
  id: "openai",
  name: "OpenAI / Compatible",
  async completeJson({ systemPrompt, userPrompt, settings, temperature = 0.25 }) {
    const apiKey = settings.openaiApiKey?.trim();
    if (!apiKey) {
      throw new Error("OpenAI API key is missing. Add it in Settings or enable Demo Mode.");
    }
    const baseUrl = (settings.openaiBaseUrl?.trim() || "https://api.openai.com/v1").replace(/\/+$/, "");
    const model = settings.openaiModel?.trim() || "gpt-4o-mini";

    const data = await fetchJsonWithTimeout(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        temperature,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ]
      })
    });

    const text = data?.choices?.[0]?.message?.content || "";
    return parseJsonSafe(text);
  },
  async test(settings) {
    await this.completeJson({
      systemPrompt: "Return valid JSON: {\"ok\": true}",
      userPrompt: "Ping",
      settings,
      temperature: 0
    });
    return `OpenAI-compatible (${settings.openaiModel || "gpt-4o-mini"}) connected.`;
  }
};

export const LLM_ADAPTERS = {
  gemini: GeminiLlmAdapter,
  openai: OpenAiLlmAdapter
};

export function buildHeuristicQueries(selection, angle) {
  const terms = extractTopicTerms(selection?.text || "", 5);
  const core = terms.length > 0 ? terms.join(" ") : (selection?.text || "").slice(0, 80);
  const angleHint = angle ? ` ${angle}` : "";
  return {
    supporting: `${core} recent data evidence research${angleHint}`.trim(),
    contrasting: `${core} criticism counterargument limitations trade-offs`.trim(),
    factCheck: `${core} fact check primary source verification`.trim()
  };
}

export async function planSearchQueries({ selection, angle, settings }) {
  const fallback = buildHeuristicQueries(selection, angle);
  if (settings.demoMode) {
    return fallback;
  }

  const adapter = LLM_ADAPTERS[settings.llmProvider] || GeminiLlmAdapter;
  try {
    const systemPrompt =
      "You are a research query planner. Return JSON with 3 concise web search queries tailored to verify and contextualize the highlighted quote: {\"supporting\": string, \"contrasting\": string, \"factCheck\": string}. Keep each query under 12 words.";
    const userPrompt = [
      `Highlighted text: "${selection.text}"`,
      selection.surroundingContext ? `Surrounding context: "${selection.surroundingContext}"` : "",
      selection.pageTitle ? `Page title: "${selection.pageTitle}"` : "",
      angle ? `User focus angle: "${angle}"` : ""
    ]
      .filter(Boolean)
      .join("\n");

    const res = await adapter.completeJson({
      systemPrompt,
      userPrompt,
      settings,
      temperature: 0.2
    });

    return {
      supporting: res?.supporting || fallback.supporting,
      contrasting: res?.contrasting || fallback.contrasting,
      factCheck: res?.factCheck || fallback.factCheck
    };
  } catch {
    return fallback;
  }
}

const VALID_TYPES = new Set(["supporting", "contrasting", "fact_check", "implications"]);
const DEFAULT_BADGES = {
  supporting: "New Context / Backing",
  contrasting: "Contrasting View",
  fact_check: "Fact-Check Signal",
  implications: "Broader Implications"
};

function normalizeAnalysisPayload(raw, sources, providerName) {
  const groups = Array.isArray(raw?.groups) ? raw.groups : [];
  const normalizedGroups = groups
    .map((g, idx) => {
      const type = VALID_TYPES.has(g.type) ? g.type : idx === 0 ? "supporting" : "implications";
      const indices = Array.isArray(g.sourceIndices) ? g.sourceIndices : [];
      const mappedSources = indices
        .map((i) => sources[i])
        .filter(Boolean);

      return {
        id: g.id || `${type}_${idx}`,
        type,
        badge: g.badge || DEFAULT_BADGES[type],
        title: g.title || DEFAULT_BADGES[type],
        verdict: type === "fact_check" ? g.verdict || "Mixed / Disputed" : undefined,
        confidence: g.confidence || "Medium",
        summary: g.summary || "",
        keyPoints: Array.isArray(g.keyPoints) ? g.keyPoints.filter(Boolean).slice(0, 5) : [],
        sources:
          mappedSources.length > 0
            ? mappedSources
            : sources.filter((s) => s.queryType === type).slice(0, 3)
      };
    })
    .filter((g) => g.summary || g.keyPoints.length > 0);

  const ideas = Array.isArray(raw?.ideas)
    ? raw.ideas
        .map((idea) => ({
          category: idea.category || "Follow-up Question",
          title: idea.title || "Explore deeper",
          description: idea.description || ""
        }))
        .filter((i) => i.title && i.description)
        .slice(0, 5)
    : [];

  return {
    providerUsed: providerName,
    overallSummary: raw?.overallSummary || "",
    groups: normalizedGroups,
    ideas
  };
}

export async function synthesizeClusters({ selection, angle, sources, settings }) {
  if (settings.demoMode) {
    return generateMockAnalysis({ selection, angle, sources });
  }

  const adapter = LLM_ADAPTERS[settings.llmProvider] || GeminiLlmAdapter;

  const indexedSources = sources.map((s, idx) => ({
    index: idx,
    title: s.title,
    domain: s.domain,
    url: s.url,
    queryType: s.queryType,
    snippet: s.snippet
  }));

  const systemPrompt = `You are ContextLens, an analytical research assistant.
Given a highlighted passage from a webpage and retrieved web search sources, cluster the findings into clear thematic groups, evaluate fact-check credibility, and synthesize 3-5 distinct actionable ideas/angles.

Return ONLY valid JSON matching this schema:
{
  "overallSummary": "1-2 sentence executive takeaway",
  "groups": [
    {
      "id": "supporting",
      "type": "supporting" | "contrasting" | "fact_check" | "implications",
      "badge": "New Context / Backing" | "Contrasting View" | "Fact-Check Signal" | "Broader Implications",
      "title": "Short descriptive cluster heading",
      "verdict": "Supported" | "Mixed / Disputed" | "Unverified" | "Misleading" (ONLY include on fact_check group),
      "confidence": "High" | "Medium" | "Low",
      "summary": "2-3 concise sentences grounded in the provided sources",
      "keyPoints": ["concise bullet 1", "concise bullet 2"],
      "sourceIndices": [0, 2]
    }
  ],
  "ideas": [
    {
      "category": "Counter-thesis" | "Follow-up Question" | "Discussion Angle" | "Blind-spot Check",
      "title": "Short punchy idea title",
      "description": "1-2 sentences explaining the actionable angle or question"
    }
  ]
}

Rules:
- Always include at least: one "supporting" group, one "contrasting" group, and one "fact_check" group (optionally an "implications" group).
- Cite ONLY sourceIndices that exist in the provided sources list. Do not invent URLs.
- Keep writing crisp, scannable, neutral, and intellectually honest.
- Generate 3 to 5 distinct ideas.`;

  const userPrompt = JSON.stringify(
    {
      selection: {
        text: selection.text,
        surroundingContext: selection.surroundingContext || "",
        pageTitle: selection.pageTitle || "",
        pageUrl: selection.pageUrl || ""
      },
      requestedAngle: angle || null,
      sources: indexedSources
    },
    null,
    2
  );

  const raw = await adapter.completeJson({
    systemPrompt,
    userPrompt,
    settings,
    temperature: 0.25
  });

  return normalizeAnalysisPayload(raw, sources, adapter.name);
}

export async function testLlmConnection(settings) {
  if (settings.demoMode) {
    return "Demo Mode is active (using simulated analysis).";
  }
  const adapter = LLM_ADAPTERS[settings.llmProvider];
  if (!adapter) {
    throw new Error(`Unknown LLM provider: ${settings.llmProvider}`);
  }
  return adapter.test(settings);
}
