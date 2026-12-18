# ContextLens — Chrome Side Panel Research Assistant (MV3)

**ContextLens** is a Manifest V3 Chrome Extension that analyzes highlighted text on any webpage, runs targeted web searches (supporting context, counterarguments, and fact-checks), clusters findings into scannable thematic cards, and surfaces 3–5 distinct ideas/angles inside Chrome's Side Panel.

## Key Features
- **Zero-Friction Triggers**:
  - **Right-click menu**: Highlight text → Right-click → **Analyze with ContextLens** (opens & focuses the Side Panel automatically).
  - **Floating Analyze Chip**: Optional one-click pill near highlighted text (rendered in an isolated Shadow DOM, toggleable in Settings).
- **Multi-Angle Web Research & Fact-Checking**:
  - Gathers **New Context / Backing**, **Contrasting Views**, **Fact-Check Signals** (`Supported`, `Mixed / Disputed`, `Unverified`, `Misleading`), and **Broader Implications**.
  - Surfaces **Idea Sparks** (*Counter-thesis*, *Follow-up Question*, *Discussion Angle*, *Blind-spot Check*) with one-click exploration.
- **Provider Adapter Architecture**:
  - **Demo / Mock Mode** enabled by default so you can test the full workflow and Side Panel UI immediately.
  - **LLM Adapters**: Google Gemini (`gemini-2.5-flash` or other models) and OpenAI / OpenAI-compatible endpoints.
  - **Search Adapters**: Gemini Grounded Google Search (uses your Gemini key directly), Tavily Search, Serper.dev, and Google Custom Search (CSE).
- **Side Panel Productivity**:
  - Progressive stage indicators (`Searching sources...` → `Grouping perspectives...` → `Drafting summaries & ideas...`)
  - Filter by group (`All`, `Backing`, `Contrasting`, `Fact-Check`, `Ideas`)
  - **Copy Brief** (Markdown export), **Re-run with angle**, **Pin / Save** (`chrome.storage.local`), and **Clear / New Selection**.

## Folder Structure
```text
├── manifest.json
├── background.js
├── content/
│   └── content.js
├── lib/
│   ├── markdown.js
│   ├── pipeline.js
│   ├── storage.js
│   └── providers/
│       ├── llm-adapters.js
│       ├── mock-data.js
│       └── search-adapters.js
├── sidepanel/
│   ├── sidepanel.html
│   ├── sidepanel.css
│   └── sidepanel.js
├── options/
│   ├── options.html
│   ├── options.css
│   └── options.js
└── icons/
    ├── icon16.png
    ├── icon32.png
    ├── icon48.png
    └── icon128.png
```

## Load Unpacked in Chrome
1. Open Google Chrome (version 116+ recommended for full `chrome.sidePanel` support) and navigate to `chrome://extensions`.
2. Toggle **Developer mode** ON (top-right corner).
3. Click **Load unpacked** and select this folder (`c:\TJ\EAG V4\Assign2`).
4. Pin the **ContextLens** icon from the Chrome Extensions toolbar puzzle menu for quick access.

## Try Immediately (Demo Mode)
1. Click the **ContextLens** toolbar icon to open the Side Panel and click one of the sample passages, **or** open any article/webpage, highlight a claim, and click the floating **Analyze** chip (or right-click → **Analyze with ContextLens**).
2. Demo Mode is active out of the box so you can inspect progressive loading, collapsible group cards, filters, pinning, and Markdown export without configuring keys first.

## Configure Live API Keys
1. Open the **Settings** drawer inside the Side Panel (gear icon or **Demo Mode** pill) — or right-click the extension icon → **Options**.
2. Turn **Demo / Mock Mode** OFF.
3. Choose your **LLM Provider** and **Web Search Provider**:
   - **Easiest live setup (single key)**: Select **Google Gemini** for LLM and **Gemini Grounded Google Search** for Search, then enter your Gemini API key.
   - **Dedicated Search + LLM**: Pair Gemini or OpenAI with **Tavily**, **Serper**, or **Google Custom Search (CSE)**.
4. Click **Test Keys** to verify connectivity, then click **Save Settings**.

> All API keys and pinned analyses are stored locally on your machine using `chrome.storage.local` and are never hardcoded in source files.
