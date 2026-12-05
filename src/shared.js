var MAX_FILES = 20;
var MAX_BYTES = 2000000;
var SUFFIX_ALPHABET = "abcdefghijkmnopqrstuvwxyz23456789";

var MSG = {
  name: "Enter a name using letters or numbers.",
  empty: "Add a photo from your camera or gallery.",
  limit: "20 photos is the limit. Remove one to add another.",
  unsupported: "This file is not supported by our system.",
  sendFail: "That photo did not send. Try again.",
  driveFull: "The event folder is full. Tell the organiser.",
  offline: "You are offline. These photos stay on this phone until you send them.",
  guest: "This phone can no longer change that photo.",
  memory: "This phone could not remember the set. Keep this page open if you want to change these photos.",
  size: "That photo is too large after preparing. Try another.",
  missing: "That photo is no longer in the folder.",
  nothing: "Nothing new to send.",
  time: "The time on this photo is not valid.",
  serial: "That photo number is not valid."
};

function fail(code, message) {
  return { ok: false, code: code, message: message };
}

function sanitizeName(value) {
  var cleaned = String(value || "").replace(/\s+/g, "").replace(/[^A-Za-z0-9]/g, "");
  if (!cleaned) return "";
  return cleaned.slice(0, 24);
}

function validateGuestId(value) {
  var ok = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ""));
  return ok ? "" : MSG.guest;
}

function validateSerial(value) {
  return /^(0[1-9]|1[0-9]|20)$/.test(String(value || "")) ? "" : MSG.serial;
}

function validateHhmm(value) {
  return /^([01][0-9]|2[0-3])[0-5][0-9]$/.test(String(value || "")) ? "" : MSG.time;
}

function fileBase(displayName, hhmm, serial) {
  return sanitizeName(displayName) + "_" + hhmm + "_" + serial;
}

function uniqueFilename(existingNames, base, random) {
  var taken = {};
  (existingNames || []).forEach(function (name) {
    taken[name] = true;
  });
  var plain = base + ".jpg";
  if (!taken[plain]) return plain;
  var roll = typeof random === "function" ? random : Math.random;
  var i;
  for (i = 0; i < 8; i += 1) {
    var a = SUFFIX_ALPHABET.charAt(Math.floor(roll() * SUFFIX_ALPHABET.length));
    var b = SUFFIX_ALPHABET.charAt(Math.floor(roll() * SUFFIX_ALPHABET.length));
    var candidate = base + "_" + a + b + ".jpg";
    if (!taken[candidate]) return candidate;
  }
  return base + "_" + String(Date.now()) + ".jpg";
}

function parseDescription(text) {
  try {
    var parsed = JSON.parse(text || "");
    if (!parsed || typeof parsed !== "object") return {};
    return parsed;
  } catch (error) {
    return {};
  }
}

function byteAt(bytes, index) {
  var value = bytes[index];
  return value < 0 ? value + 256 : value;
}

function isJpeg(bytes) {
  if (!bytes || bytes.length < 3) return false;
  return byteAt(bytes, 0) === 0xff && byteAt(bytes, 1) === 0xd8 && byteAt(bytes, 2) === 0xff;
}

function normalizeBase64(value) {
  var text = String(value || "");
  var comma = text.indexOf(",");
  if (text.indexOf("data:") === 0 && comma !== -1) text = text.slice(comma + 1);
  return text.replace(/\s+/g, "");
}

function activeFiles(store) {
  return store.listFiles().filter(function (file) {
    return !file.trashed;
  });
}

function handleEventStats(req, store) {
  var files = activeFiles(store);
  var guests = {};
  files.forEach(function (file) {
    var meta = parseDescription(file.description);
    if (meta && meta.guestId) guests[String(meta.guestId)] = true;
  });
  return { ok: true, users: Object.keys(guests).length, images: files.length };
}

function stamp(store) {
  if (store && typeof store.now === "function") return store.now();
  return new Date().toISOString();
}

function readBytes(req, store) {
  if (req.mimeType !== "image/jpeg") return { error: fail("TYPE", MSG.unsupported) };
  var bytes = store.decode(normalizeBase64(req.base64));
  if (!bytes || !isJpeg(bytes)) return { error: fail("TYPE", MSG.unsupported) };
  if (bytes.length > MAX_BYTES) return { error: fail("SIZE", MSG.size) };
  return { bytes: bytes };
}

function checkIdentity(req) {
  var guestError = validateGuestId(req.guestId);
  if (guestError) return fail("GUEST", guestError);
  if (!sanitizeName(req.displayName)) return fail("NAME", MSG.name);
  var serialError = validateSerial(req.serial);
  if (serialError) return fail("SERIAL", serialError);
  var timeError = validateHhmm(req.hhmm);
  if (timeError) return fail("TIME", timeError);
  return null;
}

function descriptionFor(req, serial, hhmm, uploadedAt) {
  return JSON.stringify({
    v: 1,
    guestId: req.guestId,
    serial: serial,
    displayName: sanitizeName(req.displayName),
    hhmm: hhmm,
    uploadedAt: uploadedAt
  });
}

function handleUpload(req, store) {
  var identity = checkIdentity(req || {});
  if (identity) return identity;
  var image = readBytes(req, store);
  if (image.error) return image.error;
  var files = activeFiles(store);
  var mine = files.filter(function (file) {
    return parseDescription(file.description).guestId === req.guestId;
  });
  if (mine.length >= MAX_FILES) return fail("LIMIT", MSG.limit);
  var serialTaken = mine.some(function (file) {
    return parseDescription(file.description).serial === req.serial;
  });
  if (serialTaken) return fail("SERIAL", MSG.serial);
  var filename = uniqueFilename(files.map(function (file) { return file.name; }), fileBase(req.displayName, req.hhmm, req.serial));
  var created = store.createFile({
    name: filename,
    bytes: image.bytes,
    mimeType: "image/jpeg",
    description: descriptionFor(req, req.serial, req.hhmm, stamp(store))
  });
  return { ok: true, file: { id: created.id, name: created.name, serial: req.serial, hhmm: req.hhmm } };
}

function findOwned(files, fileId, guestId) {
  var file = null;
  files.forEach(function (item) {
    if (item.id === fileId) file = item;
  });
  if (!file) return { error: fail("MISSING", MSG.missing) };
  var meta = parseDescription(file.description);
  if (meta.guestId !== guestId) return { error: fail("GUEST", MSG.guest) };
  return { file: file, meta: meta };
}

function handleReplace(req, store) {
  var identity = checkIdentity(req || {});
  if (identity) return identity;
  if (!req.fileId) return fail("MISSING", MSG.missing);
  var image = readBytes(req, store);
  if (image.error) return image.error;
  var files = activeFiles(store);
  var owned = findOwned(files, req.fileId, req.guestId);
  if (owned.error) return owned.error;
  var serial = owned.meta.serial;
  var others = files.filter(function (file) { return file.id !== owned.file.id; }).map(function (file) { return file.name; });
  var filename = uniqueFilename(others, fileBase(req.displayName, req.hhmm, serial));
  var created = store.createFile({
    name: filename,
    bytes: image.bytes,
    mimeType: "image/jpeg",
    description: descriptionFor(req, serial, req.hhmm, stamp(store))
  });
  try {
    store.trashFile(owned.file.id);
  } catch (error) {
    try { store.trashFile(created.id); } catch (ignore) { /* keep the original if both fail */ }
    throw error;
  }
  return { ok: true, file: { id: created.id, name: created.name, serial: serial, hhmm: req.hhmm } };
}

function handleTrash(req, store) {
  var guestError = validateGuestId(req && req.guestId);
  if (guestError) return fail("GUEST", guestError);
  if (!req.fileId) return fail("MISSING", MSG.missing);
  var owned = findOwned(activeFiles(store), req.fileId, req.guestId);
  if (owned.error) return owned.error;
  store.trashFile(owned.file.id);
  return { ok: true, id: owned.file.id };
}

function handleRename(req, store) {
  var guestError = validateGuestId(req && req.guestId);
  if (guestError) return fail("GUEST", guestError);
  var displayName = sanitizeName(req.displayName);
  if (!displayName) return fail("NAME", MSG.name);
  var requested = req.files || [];
  if (!requested.length) return fail("MISSING", MSG.missing);
  var files = activeFiles(store);
  var claimed = {};
  files.forEach(function (file) { claimed[file.name] = file.id; });
  var plan = [];
  var i;
  for (i = 0; i < requested.length; i += 1) {
    var owned = findOwned(files, requested[i].fileId, req.guestId);
    if (owned.error) return owned.error;
    var others = [];
    Object.keys(claimed).forEach(function (name) {
      if (claimed[name] !== owned.file.id) others.push(name);
    });
    var filename = uniqueFilename(others, fileBase(displayName, owned.meta.hhmm, owned.meta.serial));
    delete claimed[owned.file.name];
    claimed[filename] = owned.file.id;
    plan.push({
      id: owned.file.id,
      name: filename,
      description: JSON.stringify({
        v: 1,
        guestId: owned.meta.guestId,
        serial: owned.meta.serial,
        displayName: displayName,
        hhmm: owned.meta.hhmm,
        uploadedAt: owned.meta.uploadedAt
      })
    });
  }
  for (i = 0; i < plan.length; i += 1) {
    store.updateFile(plan[i].id, { name: plan[i].name, description: plan[i].description });
  }
  return {
    ok: true,
    files: plan.map(function (item) { return { id: item.id, name: item.name }; })
  };
}
