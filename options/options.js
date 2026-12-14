const KEYS = ["webAppUrl", "sheetName", "defaultEmail"];
const statusEl = document.getElementById("status");
const copyStatus = document.getElementById("copy-status");

async function load() {
  const stored = await chrome.storage.local.get(KEYS);
  for (const key of KEYS) {
    if (stored[key]) document.getElementById(key).value = stored[key];
  }
}

document.getElementById("copy-script").addEventListener("click", async () => {
  try {
    const response = await fetch(chrome.runtime.getURL("apps-script/Code.gs"));
    const text = await response.text();
    await navigator.clipboard.writeText(text);
    copyStatus.hidden = false;
    copyStatus.className = "status ok";
    copyStatus.textContent = "Copied. Paste it into Apps Script.";
  } catch (error) {
    copyStatus.hidden = false;
    copyStatus.className = "status err";
    copyStatus.textContent = error.message;
  }
});

document.getElementById("form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const patch = {};
  for (const key of KEYS) {
    patch[key] = document.getElementById(key).value.trim();
  }
  try {
    await chrome.storage.local.set(patch);
    statusEl.hidden = false;
    statusEl.className = "status ok";
    statusEl.textContent = "Saved. You can close this tab.";
  } catch (error) {
    statusEl.hidden = false;
    statusEl.className = "status err";
    statusEl.textContent = error.message;
  }
});

load();
