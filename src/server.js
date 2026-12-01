var FOLDER_ID = "1mNIlLCpXCSOqkrjbkXynRSZN1Uvf6as3";

function doGet() {
  var page = HtmlService.createTemplateFromFile("Index");
  page.webAppUrl = ScriptApp.getService().getUrl();
  return page.evaluate()
    .setTitle("Photo drop")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function doPost(e) {
  var body = {};
  try {
    body = JSON.parse(e.postData && e.postData.contents ? e.postData.contents : "{}");
  } catch (error) {
    return jsonResult_({ ok: false, code: "DRIVE", message: MSG.sendFail });
  }
  var payload = body.payload || {};
  var result = { ok: false, code: "DRIVE", message: MSG.sendFail };
  if (body.action === "uploadFile") result = uploadFile(payload);
  else if (body.action === "replaceFile") result = replaceFile(payload);
  else if (body.action === "trashFile") result = trashFile(payload);
  else if (body.action === "renameSet") result = renameSet(payload);
  else if (body.action === "eventStats") result = eventStats(payload);
  return jsonResult_(result);
}

function jsonResult_(result) {
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

function uploadFile(req) {
  return runHandler_(function () { return handleUpload(req, driveStore_()); });
}

function replaceFile(req) {
  return runHandler_(function () { return handleReplace(req, driveStore_()); });
}

function trashFile(req) {
  return runHandler_(function () { return handleTrash(req, driveStore_()); });
}

function renameSet(req) {
  return runHandler_(function () { return handleRename(req, driveStore_()); });
}

function eventStats(req) {
  return runHandler_(function () { return handleEventStats(req, driveStore_()); });
}

function runHandler_(fn) {
  try {
    return fn();
  } catch (error) {
    var text = String(error && error.message ? error.message : error);
    var full = /quota|storage|exceeded/i.test(text);
    return { ok: false, code: "DRIVE", message: full ? MSG.driveFull : MSG.sendFail };
  }
}

function driveStore_() {
  var folder = DriveApp.getFolderById(FOLDER_ID);
  return {
    listFiles: function () {
      var out = [];
      var iterator = folder.getFiles();
      while (iterator.hasNext()) {
        var file = iterator.next();
        out.push({
          id: file.getId(),
          name: file.getName(),
          description: file.getDescription() || "",
          trashed: file.isTrashed()
        });
      }
      return out;
    },
    createFile: function (spec) {
      var blob = Utilities.newBlob(spec.bytes, "image/jpeg", spec.name);
      var file = folder.createFile(blob);
      file.setDescription(spec.description);
      return { id: file.getId(), name: file.getName() };
    },
    updateFile: function (id, spec) {
      var file = DriveApp.getFileById(id);
      file.setName(spec.name);
      file.setDescription(spec.description);
    },
    trashFile: function (id) {
      DriveApp.getFileById(id).setTrashed(true);
    },
    decode: function (b64) {
      try {
        return Utilities.base64Decode(b64);
      } catch (error) {
        return null;
      }
    }
  };
}
