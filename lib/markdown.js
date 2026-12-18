/**
 * Convert an analysis state/result into a clean Markdown brief.
 */
export function analysisToMarkdown({ selection, angle, result }) {
  if (!result) return "";

  const lines = [];
  lines.push("# ContextLens Research Brief");
  lines.push("");

  if (selection?.text) {
    lines.push(`> "${selection.text.trim()}"`);
    if (selection.pageTitle || selection.pageUrl) {
      const sourceLabel = selection.pageTitle || selection.domain || "Source";
      lines.push(
        selection.pageUrl
          ? `> — [${sourceLabel}](${selection.pageUrl})`
          : `> — ${sourceLabel}`
      );
    }
    lines.push("");
  }

  if (angle) {
    lines.push(`**Angle:** ${angle}`);
    lines.push("");
  }

  if (result.overallSummary) {
    lines.push("## Overview");
    lines.push(result.overallSummary);
    lines.push("");
  }

  if (Array.isArray(result.groups) && result.groups.length > 0) {
    for (const group of result.groups) {
      const badgeParts = [group.title];
      if (group.verdict) badgeParts.push(`[${group.verdict}]`);
      else if (group.confidence) badgeParts.push(`(${group.confidence} confidence)`);

      lines.push(`## ${badgeParts.join(" ")}`);
      if (group.summary) {
        lines.push(group.summary);
        lines.push("");
      }

      if (Array.isArray(group.keyPoints) && group.keyPoints.length > 0) {
        for (const pt of group.keyPoints) {
          lines.push(`- ${pt}`);
        }
        lines.push("");
      }

      if (Array.isArray(group.sources) && group.sources.length > 0) {
        lines.push("**Sources:**");
        for (const src of group.sources) {
          lines.push(`- [${src.title || src.domain || src.url}](${src.url})`);
        }
        lines.push("");
      }
    }
  }

  if (Array.isArray(result.ideas) && result.ideas.length > 0) {
    lines.push("## Ideas & Angles");
    for (const idea of result.ideas) {
      const tag = idea.category ? `[${idea.category}] ` : "";
      lines.push(`- **${tag}${idea.title}:** ${idea.description}`);
    }
    lines.push("");
  }

  return lines.join("\n").trim();
}
