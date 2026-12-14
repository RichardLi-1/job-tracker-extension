import { getSettings } from "./lib/storage.js";
import { fetchSheetRows, saveJob } from "./lib/save.js";

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
});

chrome.runtime.onStartup.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
});

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) throw new Error("No active tab.");
  return tab;
}

async function extractFromTab() {
  const tab = await activeTab();
  if (!tab.url || tab.url.startsWith("chrome://") || tab.url.startsWith("chrome-extension://")) {
    throw new Error("Open a job posting page first. This page cannot be read.");
  }

  const send = () =>
    chrome.tabs.sendMessage(tab.id, { type: "EXTRACT_JOB" });

  try {
    const result = await send();
    if (result?.ok) return result.data;
    throw new Error(result?.error || "Extract failed.");
  } catch (error) {
    const injectable = String(error.message || "").includes("Receiving end does not exist");
    if (!injectable && !String(error.message || "").includes("Could not establish connection")) {
      throw error;
    }
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["visa.js", "grad.js", "extractors.js", "content.js"],
    });
    const retry = await send();
    if (!retry?.ok) throw new Error(retry?.error || "Could not read this page.");
    return retry.data;
  }
}

async function handleMessage(message) {
  switch (message?.type) {
    case "EXTRACT_JOB":
      return { ok: true, data: await extractFromTab() };
    case "SAVE_JOB":
      return { ok: true, data: await saveJob(message.payload) };
    case "GET_SHEET_ROWS":
      return { ok: true, data: await fetchSheetRows() };
    case "GET_SETTINGS":
      return { ok: true, data: await getSettings() };
    default:
      throw new Error("Unknown message.");
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  handleMessage(message)
    .then(sendResponse)
    .catch((error) => sendResponse({ ok: false, error: error.message || String(error) }));
  return true;
});
