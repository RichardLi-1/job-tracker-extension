(function (root) {
  const KEYWORD =
    /\b(?:graduat(?:e(?!\s+(?:students?|degrees?|programs?|school|level|studies|research))|es|ing|ion)|class\s+of\s+20\d{2}|degree\s+(?:completion|conferral)|completion\s+date)\b/i;

  // Requirements that matter for interns even when no date is given.
  const RETURNING =
    /\b(?:returning\s+to\s+(?:school|university|college|(?:your|their)\s+studies)|(?:at\s+least\s+)?(?:one|1|a)\s+(?:semester|term|quarter|year)\s+(?:of\s+(?:school|study|studies)\s+)?(?:remaining|left)|remaining\s+(?:in|of)\s+(?:your|their)\s+(?:degree|program|studies))\b/i;

  const DATE =
    /\b(?:(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?,?\s+(?:of\s+)?(?:\d{1,2},?\s+)?|(?:spring|summer|fall|autumn|winter)\s+(?:of\s+|term\s+|semester\s+)?|\d{1,2}\/(?:\d{1,2}\/)?)?20\d{2}\b/gi;

  const BOUNDARY = /[.!?](?=\s|$)|\n/g;
  const MAX_HITS = 6;

  function sentences(text) {
    const out = [];
    let start = 0;
    BOUNDARY.lastIndex = 0;
    let match;
    const push = (end) => {
      const raw = text.slice(start, end);
      const lead = raw.length - raw.trimStart().length;
      const body = raw.trim();
      if (body) out.push({ start: start + lead, end: start + lead + body.length, text: body });
    };
    while ((match = BOUNDARY.exec(text))) {
      push(match.index + match[0].length);
      start = match.index + match[0].length;
    }
    push(text.length);
    return out;
  }

  // Only dates near the graduation wording count, so "runs during the summer
  // of 2027 for students graduating between December 2027 and June 2028"
  // yields the grad window, not the internship term.
  function datesIn(sentence) {
    const dates = [];
    const keyword = sentence.text.match(KEYWORD);
    const from = keyword ? keyword.index - 3 : -Infinity;
    const to = keyword ? keyword.index + keyword[0].length + 90 : Infinity;
    DATE.lastIndex = 0;
    let match;
    while ((match = DATE.exec(sentence.text))) {
      if (match.index + match[0].length < from || match.index > to) continue;
      dates.push({
        start: sentence.start + match.index,
        end: sentence.start + match.index + match[0].length,
        text: match[0],
      });
    }
    return dates;
  }

  function scan(text) {
    const value = String(text || "");
    const hits = [];
    for (const sentence of sentences(value)) {
      if (sentence.text.length > 400) continue;
      const dates = datesIn(sentence);
      const graduation = KEYWORD.test(sentence.text) && dates.length > 0;
      if (!graduation && !RETURNING.test(sentence.text)) continue;
      hits.push({ ...sentence, dates, kind: graduation ? "date" : "returning" });
      if (hits.length >= MAX_HITS) break;
    }
    hits.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "date" ? -1 : 1));
    return {
      status: hits.some((hit) => hit.kind === "date") ? "date" : hits.length ? "returning" : "none",
      hits,
    };
  }

  function summary(result) {
    if (!result || result.status === "none") return "";
    return result.hits
      .map((hit) => hit.text.replace(/\s+/g, " ").trim())
      .join(" / ")
      .slice(0, 300);
  }

  root.JobTrackerGrad = { scan, summary };
})(globalThis);
