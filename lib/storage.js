const DEFAULTS = {
  webAppUrl: "",
  sheetName: "",
  defaultEmail: "",
};

export { DEFAULTS };

export async function getSettings() {
  const stored = await chrome.storage.local.get(Object.keys(DEFAULTS));
  return { ...DEFAULTS, ...stored };
}

export async function saveSettings(patch) {
  await chrome.storage.local.set(patch);
}
