(function () {
  const HOST_ID = "job-capture-visa-root";
  const MAX_RANGES = 50;
  const dismissed = new Set();
  let timer = 0;
  let host = null;
  let chip = null;

  function jobKey() {
    try {
      const url = new URL(location.href);
      return (
        url.searchParams.get("currentJobId") ||
        url.searchParams.get("jk") ||
        url.pathname + url.search
      );
    } catch {
      return location.href;
    }
  }

  function scanRoot() {
    const hostName = location.hostname;
    if (hostName.includes("linkedin.com")) {
      return document.querySelector(
        [
          ".jobs-search__job-details",
          ".jobs-details",
          ".job-view-layout",
          ".jobs-description",
          ".jobs-description__container",
          ".jobs-box__html-content",
        ].join(", ")
      );
    }
    if (hostName.includes("indeed.com")) {
      return document.querySelector("#jobDescriptionText, .jobsearch-JobComponent");
    }
    const candidates = [
      "[data-automation-id='jobPostingDescription']",
      "#job_description",
      ".job__description",
      ".posting-description",
      "article",
      "main",
    ];
    for (const selector of candidates) {
      const el = document.querySelector(selector);
      if (el && (el.innerText || "").length > 80) return el;
    }
    return null;
  }

  function rangesIn(root, patterns) {
    if (!root || !CSS.highlights) return [];
    const ranges = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (parent.closest("script, style, noscript, textarea, input, #" + HOST_ID)) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    let node;
    while ((node = walker.nextNode())) {
      const text = node.nodeValue;
      for (const pattern of patterns) {
        pattern.lastIndex = 0;
        let match;
        while ((match = pattern.exec(text))) {
          if (!match[0]) break;
          try {
            const range = new Range();
            range.setStart(node, match.index);
            range.setEnd(node, match.index + match[0].length);
            ranges.push(range);
          } catch {
            /* text node changed mid-scan */
          }
          if (ranges.length >= MAX_RANGES) return ranges;
        }
      }
    }
    return ranges;
  }

  function gradRangesIn(root) {
    const sentences = [];
    const dates = [];
    if (!root || !CSS.highlights || !globalThis.JobTrackerGrad) return { sentences, dates };
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent || parent.closest("script, style, noscript, textarea, input, #" + HOST_ID)) {
        continue;
      }
      for (const hit of globalThis.JobTrackerGrad.scan(node.nodeValue).hits) {
        try {
          const range = new Range();
          range.setStart(node, hit.start);
          range.setEnd(node, hit.end);
          sentences.push(range);
          for (const date of hit.dates) {
            const dateRange = new Range();
            dateRange.setStart(node, date.start);
            dateRange.setEnd(node, date.end);
            dates.push(dateRange);
          }
        } catch {
          /* text node changed mid-scan */
        }
        if (sentences.length >= MAX_RANGES) return { sentences, dates };
      }
    }
    return { sentences, dates };
  }

  function clearHighlights() {
    if (!CSS.highlights) return;
    CSS.highlights.delete("jc-visa-no");
    CSS.highlights.delete("jc-visa-related");
    CSS.highlights.delete("jc-grad");
    CSS.highlights.delete("jc-grad-date");
  }

  function applyHighlights(root) {
    if (!CSS.highlights || !root || !globalThis.JobTrackerVisa) {
      clearHighlights();
      return;
    }
    const noRanges = rangesIn(root, globalThis.JobTrackerVisa.NO_SPONSOR);
    const related = rangesIn(root, globalThis.JobTrackerVisa.RELATED);
    CSS.highlights.set("jc-visa-no", new Highlight(...noRanges));
    CSS.highlights.set("jc-visa-related", new Highlight(...related));
    const grad = gradRangesIn(root);
    CSS.highlights.set("jc-grad", new Highlight(...grad.sentences));
    CSS.highlights.set("jc-grad-date", new Highlight(...grad.dates));
  }

  function ensureChip() {
    if (host && document.documentElement.contains(host)) return;
    host = document.createElement("div");
    host.id = HOST_ID;
    host.style.all = "initial";
    host.style.position = "fixed";
    host.style.right = "16px";
    host.style.bottom = "16px";
    host.style.zIndex = "2147483646";
    host.style.pointerEvents = "none";
    const shadow = host.attachShadow({ mode: "closed" });
    shadow.innerHTML = `
      <style>
        .chip {
          display: none;
          pointer-events: auto;
          max-width: 260px;
          padding: 10px 12px;
          border-radius: 10px;
          background: #7f1d1d;
          color: #fff;
          font: 12px/1.35 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
        }
        .chip.show { display: block; }
        .row { display: flex; gap: 8px; align-items: flex-start; }
        strong { font-size: 13px; }
        p { margin: 4px 0 0; opacity: 0.9; }
        button {
          all: unset;
          cursor: pointer;
          opacity: 0.8;
          font-size: 14px;
          line-height: 1;
        }
      </style>
      <div class="chip" role="status">
        <div class="row">
          <div>
            <strong>Does not sponsor visas</strong>
            <p></p>
          </div>
          <button type="button" aria-label="Dismiss">×</button>
        </div>
      </div>
    `;
    chip = shadow.querySelector(".chip");
    shadow.querySelector("button").addEventListener("click", () => {
      dismissed.add(jobKey());
      chip.classList.remove("show");
    });
    document.documentElement.appendChild(host);
  }

  function renderChip(visa) {
    ensureChip();
    const key = jobKey();
    const show =
      visa.status === "no_sponsor" && !dismissed.has(key);
    chip.classList.toggle("show", show);
    if (show) {
      const snippet = (visa.snippet || "").replace(/\s+/g, " ").trim();
      chip.querySelector("p").textContent = snippet ? `“${snippet.slice(0, 120)}”` : "";
    }
  }

  function run() {
    const root = scanRoot();
    if (!root) {
      clearHighlights();
      if (chip) chip.classList.remove("show");
      return;
    }
    applyHighlights(root);
    const visa = globalThis.JobTrackerVisa
      ? globalThis.JobTrackerVisa.scan(root.innerText || "")
      : { status: "none" };
    renderChip(visa);
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(run, 400);
  }

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (host && (mutation.target === host || host.contains(mutation.target))) continue;
      schedule();
      return;
    }
  });

  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  } else {
    document.addEventListener("DOMContentLoaded", () => {
      observer.observe(document.body, { childList: true, subtree: true });
    });
  }

  window.addEventListener("popstate", schedule);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) schedule();
  });

  schedule();
})();
