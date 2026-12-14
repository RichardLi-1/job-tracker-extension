import { getSettings } from "./storage.js";

export async function saveJob(job) {
  const settings = await getSettings();
  if (!settings.webAppUrl) {
    throw new Error("Paste your Apps Script web app URL in Options first.");
  }
  if (!job.role && !job.company) {
    throw new Error("Need at least a role or company before saving.");
  }

  const payload = { ...job };
  if (settings.sheetName) payload.sheetName = settings.sheetName;

  const response = await fetch(settings.webAppUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(payload),
    redirect: "follow",
  });
  return parseReply(response, "Save failed.");
}

export async function fetchSheetRows() {
  const settings = await getSettings();
  if (!settings.webAppUrl) return { rows: [], hint: "" };

  const url = new URL(settings.webAppUrl);
  url.searchParams.set("action", "rows");
  if (settings.sheetName) url.searchParams.set("sheetName", settings.sheetName);

  const response = await fetch(url, { redirect: "follow" });
  const data = await parseReply(response, "Could not read the sheet.");
  if (!Array.isArray(data.rows)) {
    return {
      rows: [],
      hint:
        "Your web app URL is still serving the old script. In Apps Script: Deploy → Manage deployments → ✎ → Version: New version → Deploy. Saving alone does not update the /exec URL.",
    };
  }
  return { rows: data.rows, hint: "" };
}

async function parseReply(response, fallback) {
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(
      "Apps Script did not return JSON. Use the /exec URL, and set access to Anyone."
    );
  }
  if (!data.ok) throw new Error(data.error || fallback);
  return data;
}
