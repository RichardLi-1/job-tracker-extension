(function (root) {
  const NO_SPONSOR = [
    /\b(?:we\s+)?(?:do\s+not|don't|does\s+not|doesn't|will\s+not|won't|cannot|can't|unable\s+to|not\s+able\s+to)\s+sponsor\b/gi,
    /\bnot\s+(?:currently\s+)?sponsoring\b/gi,
    /\bno(?:t)?\s+(?:visa\s+)?sponsorship(?:s)?\b/gi,
    /\bsponsorship\s+(?:is\s+)?not\s+available\b/gi,
    /\bwithout\s+(?:employer\s+|company\s+|visa\s+)?sponsorship\b/gi,
    /\bnot\s+offer(?:ing)?\s+(?:visa\s+)?sponsorship\b/gi,
    /\bvisa\s+sponsorship\s+is\s+not\b/gi,
    /\bineligible\s+for\s+(?:visa\s+)?sponsorship\b/gi,
    /\bunrestricted\s+work\s+authorization\b/gi,
    /\bauthorized\s+to\s+work\b[\s\S]{0,80}\bwithout\s+(?:visa\s+)?sponsorship\b/gi,
    /\bmust\s+be\s+authorized\s+to\s+work\b[\s\S]{0,80}\bwithout\b/gi,
    /\b(?:u\.?s\.?\s+)?citizens?(?:\s+and|\s+or)?(?:\s+permanent\s+residents?|\s+green[\s-]?card\s+holders?)?\s+only\b/gi,
    /\bno\s+h-?1b\b/gi,
    /\bh-?1b\s+(?:visas?\s+)?(?:not|are\s+not|is\s+not)\b/gi,
    /\bwill\s+not\s+provide\s+(?:a\s+)?(?:visa|sponsorship)\b/gi,
    /\bdoes\s+not\s+provide\s+(?:visa\s+)?sponsorship\b/gi,
    /\bmust\s+(?:have|possess)\s+(?:u\.?s\.?\s+)?(?:citizenship|permanent\s+residenc(?:y|e))\b/gi,
  ];

  const RELATED = [
    /\bvisa\s+sponsorship\b/gi,
    /\bwork\s+visa(?:s)?\b/gi,
    /\bwork\s+authorization\b/gi,
    /\bauthorized\s+to\s+work\b/gi,
    /\bh-?1b\b/gi,
    /\bstem\s+opt\b/gi,
    /\bimmigration\s+status\b/gi,
    /\bsponsorship\s+available\b/gi,
  ];

  function collect(text, patterns) {
    const hits = [];
    const value = String(text || "");
    for (const pattern of patterns) {
      pattern.lastIndex = 0;
      let match;
      while ((match = pattern.exec(value))) {
        if (!match[0]) {
          pattern.lastIndex += 1;
          continue;
        }
        hits.push({ start: match.index, end: match.index + match[0].length, text: match[0] });
        if (hits.length >= 40) return hits;
      }
    }
    return hits;
  }

  function scan(text) {
    const noSponsor = collect(text, NO_SPONSOR);
    const related = collect(text, RELATED);
    return {
      status: noSponsor.length ? "no_sponsor" : related.length ? "mentions" : "none",
      snippet: noSponsor[0]?.text || related[0]?.text || "",
      noSponsor,
      related,
    };
  }

  root.JobTrackerVisa = { NO_SPONSOR, RELATED, scan };
})(globalThis);
