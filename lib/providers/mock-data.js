const STOP_WORDS = new Set([
  "the", "and", "for", "that", "with", "this", "from", "have", "has", "had",
  "are", "was", "were", "will", "would", "could", "should", "into", "about",
  "than", "then", "them", "they", "their", "there", "these", "those", "which",
  "while", "where", "when", "what", "who", "whom", "whose", "been", "being",
  "more", "most", "some", "such", "only", "over", "also", "very", "just",
  "because", "between", "through", "after", "before", "during", "under",
  "above", "below", "each", "other", "many", "much", "even", "well", "like"
]);

export function extractTopicTerms(text = "", maxTerms = 5) {
  const cleaned = text
    .replace(/[^\w\s-]/g, " ")
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 3 && !STOP_WORDS.has(w.toLowerCase()));

  const counts = new Map();
  for (const word of cleaned) {
    const lower = word.toLowerCase();
    counts.set(lower, { word, count: (counts.get(lower)?.count || 0) + 1 });
  }

  return Array.from(counts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, maxTerms)
    .map((entry) => entry.word);
}

function buildSearchUrl(query, engine = "scholar") {
  const q = encodeURIComponent(query);
  if (engine === "wiki") return `https://en.wikipedia.org/w/index.php?search=${q}`;
  if (engine === "news") return `https://news.google.com/search?q=${q}`;
  return `https://scholar.google.com/scholar?q=${q}`;
}

export function generateMockSearchResults(selection, queries) {
  const terms = extractTopicTerms(selection?.text || "", 4);
  const topicPhrase = terms.length > 0 ? terms.join(" ") : "selected claim";
  const shortSnippet = (selection?.text || "").slice(0, 110).trim();

  return [
    {
      title: `Empirical context & recent developments on ${terms[0] || "this topic"}`,
      url: buildSearchUrl(`${topicPhrase} research evidence`, "scholar"),
      domain: "scholar.google.com",
      snippet: `Comparative analyses examining "${shortSnippet}..." highlight measurable sector-level variance depending on baseline assumptions and measurement windows.`,
      queryType: "supporting",
      query: queries.supporting
    },
    {
      title: `Industry & policy updates: ${terms.slice(0, 2).join(" & ") || "recent reporting"}`,
      url: buildSearchUrl(`${topicPhrase} recent report`, "news"),
      domain: "news.google.com",
      snippet: `Recent reporting underscores new quantitative benchmarks and institutional adoption trends surrounding ${topicPhrase}.`,
      queryType: "supporting",
      query: queries.supporting
    },
    {
      title: `Critical perspectives and trade-offs on ${terms[0] || "the claim"}`,
      url: buildSearchUrl(`${topicPhrase} criticism limitations`, "scholar"),
      domain: "scholar.google.com",
      snippet: `Counterarguments warn against over-generalizing headline gains without accounting for selection bias, hidden operational costs, and boundary conditions.`,
      queryType: "contrasting",
      query: queries.contrasting
    },
    {
      title: `Counter-analysis: edge cases in ${terms.slice(0, 2).join(" ") || "practice"}`,
      url: buildSearchUrl(`${topicPhrase} debate counterargument`, "news"),
      domain: "news.google.com",
      snippet: `Critics note that real-world outcomes diverge sharply from controlled benchmarks when external constraints or incentive misalignment are introduced.`,
      queryType: "contrasting",
      query: queries.contrasting
    },
    {
      title: `Reference overview & primary definitions: ${terms[0] || "Context"}`,
      url: buildSearchUrl(topicPhrase, "wiki"),
      domain: "en.wikipedia.org",
      snippet: `Background consensus indicates the underlying mechanism is well-documented, though magnitude claims vary across datasets and methodologies.`,
      queryType: "fact_check",
      query: queries.factCheck
    }
  ];
}

export function generateMockAnalysis({ selection, angle, sources }) {
  const text = selection?.text || "";
  const terms = extractTopicTerms(text, 4);
  const topicLabel = terms.length > 0 ? terms.slice(0, 3).join(", ") : "the highlighted passage";
  const hasNumbers = /\d+%|\$\d+|\b\d{4}\b|\b\d+(\.\d+)?x\b/i.test(text);
  const hasStrongClaim = /\b(always|never|all|every|proves|guarantees|eliminates|doubles|triples|inevitable)\b/i.test(text);

  const verdict = hasStrongClaim
    ? "Mixed / Disputed"
    : hasNumbers
    ? "Supported"
    : "Mixed / Disputed";

  const angleNote = angle
    ? ` Reframed through your requested angle: "${angle}".`
    : "";

  const supportingSources = sources.filter((s) => s.queryType === "supporting");
  const contrastingSources = sources.filter((s) => s.queryType === "contrasting");
  const factSources = sources.filter((s) => s.queryType === "fact_check");

  return {
    providerUsed: "Demo Mode (Simulated Research)",
    overallSummary: `Analyzed "${text.slice(0, 90).trim()}${text.length > 90 ? "..." : ""}" across supporting data, opposing critiques, and baseline verification around ${topicLabel}.${angleNote}`,
    groups: [
      {
        id: "supporting",
        type: "supporting",
        badge: "New Context / Backing",
        title: "Corroborating Evidence & Fresh Context",
        confidence: "High",
        summary: `Independent literature and recent coverage around ${topicLabel} align with the core premise, adding empirical nuance on adoption patterns and measurable secondary effects.`,
        keyPoints: [
          `Broader evidence supports the directional relationship described around ${terms[0] || "the core topic"}.`,
          `Recent benchmarks emphasize implementation context—outcomes improve significantly when supporting workflows are already mature.`,
          `Adjacent case studies show compounding benefits over medium-term horizons rather than immediate one-step shifts.`
        ],
        sources: supportingSources
      },
      {
        id: "contrasting",
        type: "contrasting",
        badge: "Contrasting View",
        title: "Counterarguments, Caveats & Trade-offs",
        confidence: "Medium",
        summary: `Skeptical analyses push back on taking the claim at face value, pointing out boundary conditions, survivorship bias, and hidden switching or verification costs.`,
        keyPoints: [
          `Headline narratives often omit edge cases where ${terms[0] || "these effects"} stall or reverse under resource constraints.`,
          `Critics highlight measurement gaps between short-term pilot results and durable, system-wide outcomes.`,
          `Alternative interpretations attribute part of the observed gain to concurrent macro or tooling changes.`
        ],
        sources: contrastingSources
      },
      {
        id: "fact_check",
        type: "fact_check",
        badge: "Fact-Check Signal",
        title: "Claim Verification & Credibility Check",
        verdict,
        confidence: hasNumbers ? "High" : "Medium",
        summary: hasStrongClaim
          ? `The passage uses absolute or sweeping phrasing. While the directional trend has backing, universal claims require narrower scoping.`
          : hasNumbers
          ? `Quantitative references in the quote warrant checking primary methodology, sample size, and baseline period before citing broadly.`
          : `The core mechanism is plausible and consistent with reference summaries, though specific magnitude depends on domain context.`,
        keyPoints: [
          `Check primary source definitions and baseline comparison window before generalizing.`,
          `Distinguish correlation in observational reporting from causal proof.`
        ],
        sources: factSources.length > 0 ? factSources : supportingSources.slice(0, 1)
      },
      {
        id: "implications",
        type: "implications",
        badge: "Broader Implications",
        title: "Second-Order Effects & Decision Context",
        confidence: "Medium",
        summary: `Beyond the immediate claim on ${selection?.domain || "this page"}, the underlying dynamic shifts how teams evaluate trade-offs between speed, reliability, and governance.`,
        keyPoints: [
          `Winners tend to pair new capabilities with explicit verification loops rather than relying on raw throughput.`,
          `Expect downstream bottlenecks to migrate toward review, integration, and trust calibration.`
        ],
        sources: [...supportingSources.slice(0, 1), ...contrastingSources.slice(0, 1)]
      }
    ],
    ideas: [
      {
        category: "Counter-thesis",
        title: `Test the inverse assumption on ${terms[0] || "this claim"}`,
        description: `Ask what breaks if the opposite holds in 30% of real-world environments—where do hidden costs or failure modes appear first?`
      },
      {
        category: "Follow-up Question",
        title: "Locate the primary dataset or baseline",
        description: `Trace the exact cohort, timeframe, and control group behind this passage to see if results replicate outside early adopters.`
      },
      {
        category: "Discussion Angle",
        title: "Frame as a trade-off matrix instead of a binary",
        description: `Contrast speed/scale gains against verification overhead—readers respond strongly to concrete "when it works vs. when it fails" criteria.`
      },
      {
        category: "Blind-spot Check",
        title: "Check incentive & survivorship bias",
        description: `Evaluate whether published successes disproportionately reflect favorable conditions while quiet failures remain unreported.`
      }
    ]
  };
}
