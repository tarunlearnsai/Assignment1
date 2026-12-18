(() => {
  const SETTINGS_KEY = "contextlens_settings";
  const HOST_ID = "contextlens-floating-trigger-host";
  const MIN_SELECTION_LENGTH = 6;
  const MAX_SELECTION_LENGTH = 2500;

  let floatingEnabled = true;
  let hostEl = null;
  let pillBtn = null;
  let hideTimer = null;
  let showTimer = null;

  // Load initial setting
  chrome.storage.local.get(SETTINGS_KEY, (data) => {
    const settings = data?.[SETTINGS_KEY];
    if (settings && typeof settings.floatingTriggerEnabled === "boolean") {
      floatingEnabled = settings.floatingTriggerEnabled;
    }
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local" || !changes[SETTINGS_KEY]) return;
    const next = changes[SETTINGS_KEY].newValue;
    if (next && typeof next.floatingTriggerEnabled === "boolean") {
      floatingEnabled = next.floatingTriggerEnabled;
      if (!floatingEnabled) removePill();
    }
  });

  function isEditableTarget(node) {
    if (!node) return false;
    const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    if (!el) return false;
    if (el.closest(`#${HOST_ID}`)) return true;
    const tag = el.tagName?.toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return true;
    return Boolean(el.isContentEditable);
  }

  function extractSurroundingContext(selection) {
    try {
      if (!selection || selection.rangeCount === 0) return "";
      const range = selection.getRangeAt(0);
      const selectedText = selection.toString().trim();
      let container = range.commonAncestorContainer;
      if (container.nodeType !== Node.ELEMENT_NODE) {
        container = container.parentElement;
      }
      const block = container?.closest("p, li, blockquote, td, article, section, div") || container;
      const fullText = (block?.innerText || block?.textContent || "").replace(/\s+/g, " ").trim();
      if (!fullText || fullText.length <= selectedText.length + 10) return "";

      const idx = fullText.indexOf(selectedText);
      if (idx === -1) return fullText.slice(0, 380);

      const start = Math.max(0, idx - 160);
      const end = Math.min(fullText.length, idx + selectedText.length + 160);
      return fullText.slice(start, end).trim();
    } catch {
      return "";
    }
  }

  function captureSelectionPayload() {
    const selection = window.getSelection();
    const text = (selection?.toString() || "").replace(/\s+/g, " ").trim();
    return {
      text: text.slice(0, MAX_SELECTION_LENGTH),
      surroundingContext: extractSurroundingContext(selection),
      pageTitle: document.title || "",
      pageUrl: window.location.href || ""
    };
  }

  function ensurePill() {
    if (hostEl && document.body?.contains(hostEl)) return;
    if (!document.body) return;

    hostEl = document.createElement("div");
    hostEl.id = HOST_ID;
    hostEl.style.position = "fixed";
    hostEl.style.zIndex = "2147483647";
    hostEl.style.pointerEvents = "none";
    hostEl.style.top = "0px";
    hostEl.style.left = "0px";

    const shadow = hostEl.attachShadow({ mode: "open" });
    shadow.innerHTML = `
      <style>
        .cl-pill {
          pointer-events: auto;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 11px;
          border-radius: 999px;
          border: 1px solid rgba(79, 70, 229, 0.24);
          background: rgba(255, 255, 255, 0.96);
          backdrop-filter: blur(8px);
          color: #1e293b;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          font-size: 12px;
          font-weight: 600;
          line-height: 1;
          box-shadow: 0 8px 24px rgba(15, 23, 42, 0.14), 0 1px 3px rgba(15, 23, 42, 0.08);
          cursor: pointer;
          user-select: none;
          transition: transform 120ms ease, box-shadow 120ms ease, background 120ms ease;
        }
        .cl-pill:hover {
          background: #ffffff;
          transform: translateY(-1px);
          box-shadow: 0 10px 26px rgba(79, 70, 229, 0.22), 0 2px 5px rgba(15, 23, 42, 0.08);
          border-color: rgba(79, 70, 229, 0.48);
        }
        .cl-pill:active {
          transform: scale(0.97);
        }
        .cl-dot {
          width: 8px;
          height: 8px;
          border-radius: 999px;
          background: linear-gradient(135deg, #4f46e5, #0d9488);
          flex-shrink: 0;
        }
        @media (prefers-color-scheme: dark) {
          .cl-pill {
            background: rgba(15, 23, 42, 0.94);
            color: #f8fafc;
            border-color: rgba(129, 140, 248, 0.35);
          }
          .cl-pill:hover {
            background: #0f172a;
          }
        }
      </style>
      <button class="cl-pill" type="button" title="Analyze highlighted text with ContextLens">
        <span class="cl-dot"></span>
        <span class="cl-label">Analyze</span>
      </button>
    `;

    pillBtn = shadow.querySelector(".cl-pill");
    pillBtn.addEventListener("mousedown", (e) => {
      e.preventDefault();
      e.stopPropagation();
    });

    pillBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const payload = captureSelectionPayload();
      if (!payload.text) {
        removePill();
        return;
      }

      const labelEl = pillBtn.querySelector(".cl-label");
      if (labelEl) labelEl.textContent = "Opening...";

      chrome.runtime.sendMessage(
        { type: "TRIGGER_ANALYSIS", selection: payload },
        () => {
          void chrome.runtime.lastError;
          setTimeout(() => removePill(), 260);
        }
      );
    });

    document.body.appendChild(hostEl);
  }

  function removePill() {
    clearTimeout(hideTimer);
    if (hostEl && hostEl.parentNode) {
      hostEl.parentNode.removeChild(hostEl);
    }
    hostEl = null;
    pillBtn = null;
  }

  function positionPillForSelection() {
    if (!floatingEnabled) return;
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
      removePill();
      return;
    }

    if (isEditableTarget(selection.anchorNode) || isEditableTarget(selection.focusNode)) {
      removePill();
      return;
    }

    const text = selection.toString().replace(/\s+/g, " ").trim();
    if (text.length < MIN_SELECTION_LENGTH) {
      removePill();
      return;
    }

    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) {
      removePill();
      return;
    }

    ensurePill();
    if (!hostEl || !pillBtn) return;

    const labelEl = pillBtn.querySelector(".cl-label");
    if (labelEl) labelEl.textContent = "Analyze";

    const pillHeight = 32;
    const pillWidth = 96;
    const margin = 8;

    let top = rect.top - pillHeight - margin;
    if (top < 8) {
      top = Math.min(window.innerHeight - pillHeight - 8, rect.bottom + margin);
    }

    let left = rect.left + rect.width / 2 - pillWidth / 2;
    left = Math.max(8, Math.min(window.innerWidth - pillWidth - 8, left));

    hostEl.style.top = `${Math.round(top)}px`;
    hostEl.style.left = `${Math.round(left)}px`;
  }

  function scheduleSelectionCheck() {
    clearTimeout(showTimer);
    showTimer = setTimeout(positionPillForSelection, 140);
  }

  document.addEventListener("mouseup", (e) => {
    if (hostEl && e.target === hostEl) return;
    scheduleSelectionCheck();
  });

  document.addEventListener("keyup", (e) => {
    if (e.key === "Escape") {
      removePill();
      return;
    }
    if (e.shiftKey || e.key === "ArrowLeft" || e.key === "ArrowRight") {
      scheduleSelectionCheck();
    }
  });

  document.addEventListener("mousedown", (e) => {
    if (hostEl && e.target === hostEl) return;
    if (hostEl) {
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => {
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed) removePill();
      }, 120);
    }
  });

  window.addEventListener("scroll", () => {
    if (hostEl) removePill();
  }, { passive: true });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "GET_SELECTION_CONTEXT") {
      sendResponse(captureSelectionPayload());
    }
  });
})();
