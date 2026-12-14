chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "EXTRACT_JOB") return;
  try {
    const data = globalThis.JobTrackerExtract.extract(location.href);
    sendResponse({ ok: true, data });
  } catch (error) {
    sendResponse({ ok: false, error: error.message || "Could not read this page." });
  }
});
