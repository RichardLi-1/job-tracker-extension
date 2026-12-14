var FOLDER_NAME = "2A Co-op JDs";

function doPost(e) {
  try {
    var job = JSON.parse(e.postData.contents);
    if (!job.role && !job.company) {
      throw new Error("Need at least a role or company.");
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = job.sheetName ? ss.getSheetByName(job.sheetName) : ss.getSheets()[0];
    if (!sheet) throw new Error("Could not find that sheet tab.");

    var file = saveJd_(job);
    sheet.appendRow([
      job.url ? hyperlink_(job.url, job.role || job.url) : job.role || "",
      job.company || "",
      job.referral || "",
      job.reqNumber || "",
      "",
      job.loginEmail || "",
      job.location || "",
      job.specialChoice || "",
      hyperlink_(file.getUrl(), "JD"),
    ]);

    return json_({ ok: true, jdUrl: file.getUrl(), fileName: file.getName() });
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  }
}

function doGet(e) {
  var params = (e && e.parameter) || {};
  if (params.action === "rows") {
    try {
      return json_({ ok: true, rows: readRows_(params.sheetName) });
    } catch (err) {
      return json_({ ok: false, error: String(err.message || err) });
    }
  }
  return json_({
    ok: true,
    message: "Job Capture is deployed. Use Save from the extension.",
  });
}

// Columns match appendRow above: A role, B company, H special choice.
function readRows_(sheetName) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = sheetName ? ss.getSheetByName(sheetName) : ss.getSheets()[0];
  if (!sheet) throw new Error("Could not find that sheet tab.");
  var last = sheet.getLastRow();
  if (last < 2) return [];
  var values = sheet.getRange(2, 1, last - 1, 8).getDisplayValues();
  var rows = [];
  for (var i = 0; i < values.length; i++) {
    var company = String(values[i][1] || "").trim();
    if (!company) continue;
    rows.push({
      row: i + 2,
      role: String(values[i][0] || "").trim(),
      company: company,
      specialChoice: String(values[i][7] || "").trim(),
    });
  }
  return rows;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function hyperlink_(url, label) {
  return '=HYPERLINK("' + quote_(url) + '","' + quote_(label) + '")';
}

function quote_(value) {
  return String(value || "").replace(/"/g, '""');
}

function saveJd_(job) {
  var folder = getOrCreateFolder_();
  var markdown = [
    "# " + (job.role || "Untitled role"),
    "",
    "**Company:** " + (job.company || ""),
    "**Location:** " + (job.location || ""),
    "**Req:** " + (job.reqNumber || ""),
    "**Grad requirement:** " + (job.gradReq || "none found"),
    "**URL:** " + (job.url || ""),
    "",
    "---",
    "",
    job.description || "(no description captured)",
    "",
  ].join("\n");
  var blob = Utilities.newBlob(markdown, "text/markdown", safeName_(job.company, job.role));
  return folder.createFile(blob);
}

function safeName_(company, role) {
  var raw = (company || "Company") + " - " + (role || "Role");
  raw = raw.replace(/[\\/:*?"<>|]/g, "").substring(0, 120).trim();
  return (raw || "Job") + ".md";
}

function getOrCreateFolder_() {
  var it = DriveApp.getFoldersByName(FOLDER_NAME);
  if (it.hasNext()) return it.next();
  return DriveApp.createFolder(FOLDER_NAME);
}
