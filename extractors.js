(function (root) {
  function clean(value) {
    return String(value || "")
      .replace(/\u00a0/g, " ")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function textOf(el) {
    return el ? clean(el.innerText || el.textContent) : "";
  }

  function firstText(selectors) {
    for (const selector of selectors) {
      const el = document.querySelector(selector);
      const value = textOf(el);
      if (value) return value;
    }
    return "";
  }

  function firstEl(selectors) {
    for (const selector of selectors) {
      const el = document.querySelector(selector);
      if (el) return el;
    }
    return null;
  }

  function meta(property) {
    const el =
      document.querySelector(`meta[property="${property}"]`) ||
      document.querySelector(`meta[name="${property}"]`);
    return el ? clean(el.getAttribute("content")) : "";
  }

  function jsonLdJobs() {
    const jobs = [];
    for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
      let data;
      try {
        data = JSON.parse(script.textContent);
      } catch {
        continue;
      }
      const nodes = Array.isArray(data) ? data : [data];
      for (const node of nodes) {
        const graph = node["@graph"] || [node];
        for (const item of graph) {
          const type = item["@type"];
          const types = Array.isArray(type) ? type : [type];
          if (types.includes("JobPosting")) jobs.push(item);
        }
      }
    }
    return jobs;
  }

  function locationFromJsonLd(job) {
    const loc = Array.isArray(job.jobLocation) ? job.jobLocation[0] : job.jobLocation;
    if (!loc) return clean(job.jobLocationType || "");
    if (typeof loc === "string") return clean(loc);
    const address = loc.address || {};
    if (typeof address === "string") return clean(address);
    return clean(
      [address.addressLocality, address.addressRegion, address.addressCountry]
        .filter(Boolean)
        .join(", ")
    );
  }

  function stripHtml(html) {
    const box = document.createElement("div");
    box.innerHTML = html;
    return box.innerText;
  }

  function fromJsonLd() {
    const job = jsonLdJobs()[0];
    if (!job) return {};
    const org = job.hiringOrganization || {};
    const identifier = job.identifier;
    let reqNumber = "";
    if (typeof identifier === "string") reqNumber = identifier;
    else if (identifier && typeof identifier === "object") {
      reqNumber = identifier.value || identifier.name || "";
    }
    return {
      role: clean(job.title),
      company: clean(org.name),
      location: locationFromJsonLd(job),
      reqNumber: clean(reqNumber),
      description: job.description ? clean(stripHtml(job.description)) : "",
    };
  }

  function reqFromText(value) {
    const text = String(value || "");
    const patterns = [
      /(?:req(?:uisition)?(?:\s*(?:number|no\.?|id|#))?)\s*[:#]?\s*([A-Z]{1,6}[-_]?\d{3,})/i,
      /\b((?:JR|REQ|R|WD|GH|JOB)[-_]?\d{4,})\b/i,
      /\b(\d{5,7})\b/,
    ];
    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match) return clean(match[1]);
    }
    return "";
  }

  function reqFromUrl(url) {
    try {
      const parsed = new URL(url);
      for (const key of ["gh_jid", "requisition", "req", "reqId", "jobId", "job_id"]) {
        const value = parsed.searchParams.get(key);
        if (value) return clean(value);
      }
      const pathMatch = parsed.pathname.match(/\b((?:JR|REQ|R|WD)[-_]?\d{4,})\b/i);
      return pathMatch ? clean(pathMatch[1]) : "";
    } catch {
      return "";
    }
  }

  function prettySlug(slug) {
    return clean(slug || "")
      .replace(/[-_]+/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }

  function companyFromHostPath(url) {
    try {
      const parsed = new URL(url);
      const host = parsed.host;
      const parts = parsed.pathname.split("/").filter(Boolean);
      if (host.includes("ashbyhq.com")) return prettySlug(parts[0]);
      if (host.includes("greenhouse.io")) return prettySlug(parts[0]);
      if (host.includes("lever.co")) return prettySlug(parts[0]);
      const workday = host.match(/^([a-z0-9-]+)\.wd\d+\.myworkdayjobs\.com$/i);
      if (workday) return prettySlug(workday[1]);
      const workdayShort = host.match(/^([a-z0-9-]+)\.myworkdayjobs\.com$/i);
      if (workdayShort) return prettySlug(workdayShort[1]);
    } catch {
      /* ignore */
    }
    return "";
  }

  const GENERIC_COMPANY =
    /^(?:careers?|jobs?|job\s+details?|job\s+search|search|home|apply|external|workday|greenhouse|lever|ashby|linkedin|indeed|university|students?|early\s+careers?|internships?)$/i;

  const ATS_HOST =
    /(?:^|\.)(?:myworkdayjobs|myworkdaysite|workday|greenhouse|lever|ashbyhq|smartrecruiters|icims|jobvite|taleo|oraclecloud|successfactors|linkedin|indeed|glassdoor|simplify|joinhandshake|wellfound|ziprecruiter|eightfold|avature|bamboohr|workable|recruitee|breezy|dayforcehcm|ultipro|paylocity|adp)\./i;

  function tidyCompany(value) {
    return clean(value)
      .replace(/^(?:careers?|jobs?|working)\s+(?:at|with)\s+/i, "")
      .replace(
        /\s+(?:careers?|jobs?|career\s+site|job\s+board|recruiting|hiring|external(?:\s+careers?)?)(?:\s+(?:site|page|portal))?$/i,
        ""
      )
      .replace(/,?\s+(?:inc\.?|llc|ltd\.?|limited|corp\.?|corporation|co\.|plc|gmbh|s\.a\.|ag)$/i, "")
      .trim();
  }

  // Workday and some JSON-LD feeds expose an internal entity code (L3HHCM20)
  // instead of the brand name. Those lose to any real-looking name.
  function looksLikeCode(name) {
    if (/\s/.test(name) || !/\d/.test(name) || /[a-z]{3,}/.test(name)) return false;
    const digits = name.replace(/\D/g, "").length;
    return digits >= 2 || (name === name.toUpperCase() && name.length >= 6);
  }

  function companyFromDomain(url) {
    try {
      const host = new URL(url).hostname.replace(/^www\./, "");
      if (ATS_HOST.test(host)) return "";
      const labels = host.split(".");
      let index = labels.length - 2;
      if (
        labels.length >= 3 &&
        labels[labels.length - 1].length === 2 &&
        /^(?:co|com|ac|org)$/.test(labels[index])
      ) {
        index -= 1;
      }
      return index >= 0 ? prettySlug(labels[index]) : "";
    } catch {
      return "";
    }
  }

  function companiesFromTitle(role) {
    const title = clean(document.title);
    const out = [];
    if (/\s+at\s+/i.test(title)) {
      out.push(title.split(/\s+at\s+/i).pop().split(/\s+[|–—-]\s+/)[0]);
    }
    const parts = title.split(/\s+[|–—-]\s+/).map(clean).filter(Boolean);
    if (parts.length > 1) out.push(parts[parts.length - 1]);
    return out.filter((part) => part.toLowerCase() !== (role || "").toLowerCase());
  }

  // Slugs come out as "L3harris" or "Nvidia"; prefer the casing the page itself uses.
  function pageCasing(name) {
    if (!name || name.length < 2) return name;
    const pattern = name
      .split(/\s+/)
      .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("[\\s-]?");
    const haystack = [
      document.title,
      meta("og:title"),
      meta("og:site_name"),
      (document.body?.innerText || "").slice(0, 20000),
    ].join("\n");
    const counts = new Map();
    const re = new RegExp(`(?<![A-Za-z0-9])${pattern}(?![A-Za-z0-9])`, "gi");
    for (const match of haystack.matchAll(re)) {
      if (match[0] === match[0].toLowerCase()) continue;
      counts.set(match[0], (counts.get(match[0]) || 0) + 1);
    }
    let best = name;
    let bestCount = counts.get(name) || 0;
    for (const [variant, count] of counts) {
      if (count > bestCount) {
        best = variant;
        bestCount = count;
      }
    }
    return best;
  }

  function pickCompany(url, role, ...preferred) {
    const candidates = [
      ...preferred,
      meta("og:site_name"),
      meta("application-name"),
      ...companiesFromTitle(role),
      companyFromHostPath(url),
      companyFromDomain(url),
    ]
      .map(tidyCompany)
      .filter((name) => name && name.length <= 60 && !GENERIC_COMPANY.test(name));
    const best = candidates.find((name) => !looksLikeCode(name)) || candidates[0] || "";
    return pageCasing(best);
  }

  function longestTextBlock(selectors) {
    let best = "";
    for (const selector of selectors) {
      for (const el of document.querySelectorAll(selector)) {
        const value = textOf(el);
        if (value.length > best.length) best = value;
      }
    }
    return best;
  }

  function detectSource(url) {
    const host = (() => {
      try {
        return new URL(url).host;
      } catch {
        return location.host;
      }
    })();
    if (host.includes("ashbyhq.com")) return "ashby";
    if (host.includes("greenhouse.io")) return "greenhouse";
    if (host.includes("lever.co")) return "lever";
    if (host.includes("myworkdayjobs.com") || host.includes("workday.com")) {
      return "workday";
    }
    return "generic";
  }

  function extractAshby(url) {
    return {
      role: firstText(["h1", '[class*="title"]']),
      company: companyFromHostPath(url),
      location: firstText(['[class*="location"]', '[class*="Location"]']),
      reqNumber: reqFromUrl(url) || reqFromText(document.body.innerText),
      description: longestTextBlock([
        '[class*="job-posting"]',
        '[class*="JobPosting"]',
        "article",
        "main",
      ]),
    };
  }

  function extractGreenhouse(url) {
    return {
      role: firstText([".job__title", "#header .app-title", ".app-title", "h1"]),
      company:
        firstText([".company-name", "#header .company-name", '[class*="company-name"]']) ||
        companyFromHostPath(url),
      location: firstText([".job__location", ".location", "#header .location"]),
      reqNumber:
        reqFromUrl(url) ||
        reqFromText(firstText([".requisition", "[class*='requisition']"])) ||
        reqFromText(document.body.innerText.slice(0, 4000)),
      description: longestTextBlock([
        "#content",
        "#job_description",
        ".job__description",
        "#app_body",
        "article",
      ]),
    };
  }

  function extractLever(url) {
    return {
      role: firstText([".posting-headline h2", "h2", "h1"]),
      company: companyFromHostPath(url),
      location: firstText([
        ".posting-categories .location",
        ".sort-by-time.location",
        ".location",
      ]),
      reqNumber: reqFromUrl(url) || reqFromText(document.body.innerText.slice(0, 4000)),
      description: longestTextBlock([
        ".posting-page .section-wrapper",
        ".posting-description",
        ".section-wrapper.page-centered",
        "article",
      ]),
    };
  }

  function extractWorkday(url) {
    const reqEl = firstEl([
      '[data-automation-id="requisitionId"]',
      '[data-automation-id="jobRequisitionId"]',
    ]);
    return {
      role: firstText([
        '[data-automation-id="jobPostingHeader"]',
        '[data-automation-id="jobPostingTitle"]',
        "h2",
        "h1",
      ]),
      company: companyFromHostPath(url),
      location: firstText([
        '[data-automation-id="locations"]',
        '[data-automation-id="location"]',
      ]),
      reqNumber:
        reqFromText(textOf(reqEl)) ||
        reqFromUrl(url) ||
        reqFromText(document.body.innerText.slice(0, 4000)),
      description: longestTextBlock([
        '[data-automation-id="jobPostingDescription"]',
        '[data-automation-id="job-posting-details"]',
        "article",
      ]),
    };
  }

  function extractGeneric(url) {
    const title = firstText(["h1"]) || meta("og:title") || clean(document.title);
    let company = meta("og:site_name") || companyFromHostPath(url);
    if (!company && document.title.includes("|")) {
      company = clean(document.title.split("|").pop());
    }
    if (!company && document.title.includes(" at ")) {
      company = clean(document.title.split(" at ").pop());
    }
    return {
      role: title,
      company,
      location: firstText(['[class*="location" i]', '[data-testid*="location" i]']),
      reqNumber: reqFromUrl(url) || reqFromText(document.body.innerText.slice(0, 5000)),
      description: longestTextBlock([
        "article",
        "main",
        '[role="main"]',
        ".job-description",
        "#job-description",
        '[class*="description"]',
      ]),
    };
  }

  const EXTRACTORS = {
    ashby: extractAshby,
    greenhouse: extractGreenhouse,
    lever: extractLever,
    workday: extractWorkday,
    generic: extractGeneric,
  };

  function merge(base, extra) {
    const out = { ...base };
    for (const key of ["role", "company", "location", "reqNumber", "description"]) {
      if (!clean(out[key]) && clean(extra[key])) out[key] = extra[key];
    }
    if ((extra.description || "").length > (out.description || "").length) {
      out.description = extra.description;
    }
    return out;
  }

  function extract(pageUrl) {
    const url = pageUrl || location.href;
    const source = detectSource(url);
    const specific = EXTRACTORS[source](url);
    const ld = fromJsonLd();
    const generic = source === "generic" ? {} : extractGeneric(url);
    const merged = merge(merge(specific, ld), generic);
    const role = clean(merged.role);
    const description = clean(merged.description);
    const visa = root.JobTrackerVisa
      ? root.JobTrackerVisa.scan(description)
      : { status: "none", snippet: "" };
    const grad = root.JobTrackerGrad
      ? root.JobTrackerGrad.scan(description)
      : { status: "none", hits: [] };
    return {
      role,
      company: pickCompany(url, role, specific.company, ld.company),
      location: clean(merged.location),
      reqNumber: clean(merged.reqNumber),
      description,
      visa,
      grad,
      url,
      source,
    };
  }

  root.JobTrackerExtract = { extract, detectSource };
})(globalThis);
