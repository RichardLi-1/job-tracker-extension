const fields = [
  "role",
  "company",
  "referral",
  "reqNumber",
  "loginEmail",
  "location",
  "specialChoice",
  "url",
  "description",
];

const statusEl = document.getElementById("status");
const sourceEl = document.getElementById("source");
const readBtn = document.getElementById("read");
const saveBtn = document.getElementById("save");
const visaFlag = document.getElementById("visa-flag");
const gradFlag = document.getElementById("grad-flag");
const sheetMatch = document.getElementById("sheet-match");
const companyInput = document.getElementById("company");

let sheetRows = null;
let sheetHint = "";
let matchTimer = 0;

function showStatus(kind, text) {
  statusEl.hidden = !text;
  statusEl.className = `status ${kind || ""}`;
  statusEl.textContent = text || "";
}

function send(type, payload) {
  return chrome.runtime.sendMessage({ type, payload });
}

function showVisa(visa) {
  visaFlag.replaceChildren();
  if (!visa || visa.status === "none") {
    visaFlag.hidden = true;
    visaFlag.className = "visa-flag";
    return;
  }
  visaFlag.hidden = false;
  const title = document.createElement("strong");
  const snippet = (visa.snippet || "").replace(/\s+/g, " ").trim();
  if (visa.status === "no_sponsor") {
    visaFlag.className = "visa-flag no";
    title.textContent = "Does not sponsor visas";
  } else {
    visaFlag.className = "visa-flag maybe";
    title.textContent = "Mentions visas / work auth";
  }
  visaFlag.append(title);
  if (snippet) {
    const quote = document.createElement("span");
    quote.textContent = `“${snippet.slice(0, 140)}”`;
    visaFlag.append(quote);
  }
}

function scanGrad(text) {
  return globalThis.JobTrackerGrad?.scan(text || "") || { status: "none", hits: [] };
}

function gradHeadline(grad) {
  const seen = new Set();
  const dates = [];
  for (const hit of grad.hits) {
    for (const date of hit.dates) {
      const text = date.text.replace(/\s+/g, " ").trim();
      if (seen.has(text.toLowerCase())) continue;
      seen.add(text.toLowerCase());
      dates.push(text);
    }
  }
  if (!dates.length) return "Returning to school required";
  return dates.length === 2 ? `${dates[0]} – ${dates[1]}` : dates.slice(0, 4).join(", ");
}

function showGrad(grad) {
  gradFlag.replaceChildren();
  gradFlag.className = "grad-flag";
  if (!grad || grad.status === "none") {
    const hasDescription = document.getElementById("description").value.trim();
    gradFlag.hidden = !hasDescription;
    if (hasDescription) {
      gradFlag.classList.add("none");
      gradFlag.textContent = "No grad date requirement found";
    }
    return;
  }
  gradFlag.hidden = false;
  const headline = document.createElement("div");
  headline.className = "grad-dates";
  headline.textContent = `${grad.status === "date" ? "Grad: " : ""}${gradHeadline(grad)}`;
  gradFlag.append(headline);
  for (const hit of grad.hits.slice(0, 1)) {
    const line = document.createElement("p");
    let cursor = hit.start;
    for (const date of hit.dates) {
      line.append(hit.text.slice(cursor - hit.start, date.start - hit.start));
      const mark = document.createElement("mark");
      mark.textContent = date.text;
      line.append(mark);
      cursor = date.end;
    }
    line.append(hit.text.slice(cursor - hit.start));
    gradFlag.append(line);
  }
}

function companyKey(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/\b(?:inc|llc|ltd|corp|corporation|co|plc|technologies|technology|group|holdings)\b\.?/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function sameCompany(a, b) {
  const x = companyKey(a);
  const y = companyKey(b);
  if (!x || !y) return false;
  if (x === y) return true;
  return Math.min(x.length, y.length) >= 4 && (x.startsWith(y) || y.startsWith(x));
}

function showSheetMatch() {
  sheetMatch.replaceChildren();
  sheetMatch.className = "sheet-match";
  const company = companyInput.value.trim();
  if (!company || (!sheetRows && !sheetHint)) {
    sheetMatch.hidden = true;
    return;
  }
  sheetMatch.hidden = false;
  if (!sheetRows) {
    const note = document.createElement("span");
    note.className = "muted";
    note.textContent = sheetHint;
    sheetMatch.append(note);
    return;
  }

  const matches = sheetRows.filter((row) => sameCompany(row.company, company));
  if (!matches.length) {
    const note = document.createElement("span");
    note.className = "muted";
    note.textContent = `${company} is not in your sheet yet.`;
    sheetMatch.append(note);
    return;
  }

  sheetMatch.classList.add("found");
  const title = document.createElement("strong");
  title.textContent = `Already in sheet: ${matches.length} row${matches.length === 1 ? "" : "s"}`;
  sheetMatch.append(title);

  const sheetName = matches[matches.length - 1].company;
  if (sheetName !== company) {
    const spelled = document.createElement("span");
    spelled.className = "muted";
    spelled.textContent = `Sheet spells it “${sheetName}”.`;
    const use = document.createElement("button");
    use.type = "button";
    use.className = "link";
    use.textContent = "Use that";
    use.addEventListener("click", () => {
      companyInput.value = sheetName;
      showSheetMatch();
    });
    spelled.append(use);
    sheetMatch.append(spelled);
  }

  const list = document.createElement("ul");
  for (const row of matches.slice(-5).reverse()) {
    const item = document.createElement("li");
    item.append(`${row.role || "(no role)"} — special choice: `);
    const choice = document.createElement("span");
    choice.className = row.specialChoice ? "choice" : "muted";
    choice.textContent = row.specialChoice || "none";
    item.append(choice);
    if (row.specialChoice) {
      const use = document.createElement("button");
      use.type = "button";
      use.className = "link";
      use.textContent = "Use";
      use.addEventListener("click", () => {
        document.getElementById("specialChoice").value = row.specialChoice;
      });
      item.append(use);
    }
    list.append(item);
  }
  sheetMatch.append(list);
  if (matches.length > 5) {
    const more = document.createElement("span");
    more.className = "muted";
    more.textContent = `Showing the latest 5 of ${matches.length}.`;
    sheetMatch.append(more);
  }
}

async function loadSheetRows() {
  try {
    const result = await send("GET_SHEET_ROWS");
    if (!result?.ok) throw new Error(result?.error || "Could not read the sheet.");
    sheetHint = result.data.hint;
    sheetRows = result.data.hint ? null : result.data.rows;
  } catch (error) {
    sheetRows = null;
    sheetHint = `Could not check the sheet: ${error.message}`;
  }
  showSheetMatch();
}

function fill(data) {
  for (const name of fields) {
    if (data[name] == null) continue;
    const el = document.getElementById(name);
    if (el) el.value = data[name];
  }
  showVisa(data.visa || globalThis.JobTrackerVisa?.scan(data.description || ""));
  showGrad(data.grad || scanGrad(data.description));
  showSheetMatch();
}

function readForm() {
  const job = {};
  for (const name of fields) {
    job[name] = document.getElementById(name).value.trim();
  }
  job.gradReq = globalThis.JobTrackerGrad?.summary(scanGrad(job.description)) || "";
  return job;
}

async function loadDefaults() {
  const result = await send("GET_SETTINGS");
  if (result?.ok && result.data?.defaultEmail && !document.getElementById("loginEmail").value) {
    document.getElementById("loginEmail").value = result.data.defaultEmail;
  }
}

async function readPage() {
  showStatus("info", "Reading this page…");
  readBtn.disabled = true;
  if (!sheetRows) loadSheetRows();
  try {
    const result = await send("EXTRACT_JOB");
    if (!result?.ok) throw new Error(result?.error || "Could not read this page.");
    fill(result.data);
    sourceEl.textContent = result.data.source
      ? `Detected: ${result.data.source}`
      : "Fields filled from this page. Fix anything wrong, then save.";
    const missing = ["role", "company", "description"].filter((key) => !result.data[key]);
    showStatus(
      missing.length ? "info" : "ok",
      missing.length
        ? `Read the page. Fill in: ${missing.join(", ")}.`
        : "Read the page. Check the fields, then save."
    );
  } catch (error) {
    showStatus("err", error.message);
  } finally {
    readBtn.disabled = false;
  }
}

document.getElementById("options").addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

readBtn.addEventListener("click", readPage);

document.getElementById("description").addEventListener("input", () => {
  const description = document.getElementById("description").value;
  showGrad(scanGrad(description));
  if (!globalThis.JobTrackerVisa) return;
  showVisa(globalThis.JobTrackerVisa.scan(description));
});

companyInput.addEventListener("input", () => {
  clearTimeout(matchTimer);
  matchTimer = setTimeout(showSheetMatch, 250);
});

document.getElementById("form").addEventListener("submit", async (event) => {
  event.preventDefault();
  saveBtn.disabled = true;
  showStatus("info", "Saving to Drive and your sheet…");
  try {
    const job = readForm();
    const result = await send("SAVE_JOB", job);
    if (!result?.ok) throw new Error(result?.error || "Save failed.");
    showStatus("ok", `Saved. JD file: ${result.data.fileName}`);
    if (sheetRows) {
      sheetRows.push({ role: job.role, company: job.company, specialChoice: job.specialChoice });
      showSheetMatch();
    }
  } catch (error) {
    showStatus("err", error.message);
  } finally {
    saveBtn.disabled = false;
  }
});

loadDefaults().then(readPage).catch(() => {});
