import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const context = { Math: Math, Date: Date, JSON: JSON, String: String, Object: Object };
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root, "src", "shared.js"), "utf8"), context);

const {
  MAX_BYTES,
  MSG,
  sanitizeName,
  fileBase,
  uniqueFilename,
  isJpeg,
  handleUpload,
  handleReplace,
  handleTrash,
  handleRename,
  handleEventStats
} = context;

const GUEST = "550e8400-e29b-41d4-a716-446655440000";
const OTHER = "550e8400-e29b-41d4-a716-446655440001";
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]);

function memoryStore(seed) {
  const files = seed || [];
  return {
    listFiles() {
      return files.filter((file) => !file.trashed).map((file) => ({ ...file }));
    },
    createFile(spec) {
      const id = "id-" + (files.length + 1);
      files.push({
        id,
        name: spec.name,
        description: spec.description,
        trashed: false,
        bytes: spec.bytes
      });
      return { id, name: spec.name };
    },
    updateFile(id, spec) {
      const file = files.find((item) => item.id === id);
      file.name = spec.name;
      file.description = spec.description;
    },
    trashFile(id) {
      const file = files.find((item) => item.id === id);
      file.trashed = true;
    },
    decode(b64) {
      try {
        const bytes = Buffer.from(b64, "base64");
        return bytes.length ? bytes : null;
      } catch (error) {
        return null;
      }
    },
    now() {
      return "2026-12-01T06:21:00.000Z";
    },
    files
  };
}

function upload(store, overrides) {
  return handleUpload({
    guestId: GUEST,
    displayName: "Tanvir Nahian",
    serial: "01",
    hhmm: "1221",
    mimeType: "image/jpeg",
    base64: Buffer.from(JPEG).toString("base64"),
    ...overrides
  }, store);
}

test("sanitizes a name into the filename stem", () => {
  assert.equal(sanitizeName("  Tanvir Nahian! "), "TanvirNahian");
  assert.equal(sanitizeName("***"), "");
  assert.equal(fileBase("Tanvir", "1221", "01"), "Tanvir_1221_01");
});

test("adds a two-character suffix only when the plain name is taken", () => {
  assert.equal(uniqueFilename([], "Tanvir_1221_01"), "Tanvir_1221_01.jpg");
  const clash = uniqueFilename(["Tanvir_1221_01.jpg"], "Tanvir_1221_01", () => 0);
  assert.equal(clash, "Tanvir_1221_01_aa.jpg");
});

test("accepts signed JPEG bytes from Apps Script", () => {
  assert.equal(isJpeg([-1, -40, -1, 10]), true);
  assert.equal(isJpeg([0, 1, 2]), false);
});

test("creates Tanvir_1221_01.jpg and refuses a 21st file", () => {
  const store = memoryStore();
  const created = upload(store);
  assert.equal(created.ok, true);
  assert.equal(created.file.name, "TanvirNahian_1221_01.jpg");
  const meta = JSON.parse(store.files[0].description);
  assert.equal(meta.guestId, GUEST);
  assert.equal(meta.serial, "01");
  assert.equal(meta.displayName, "TanvirNahian");
  assert.equal(meta.hhmm, "1221");
  assert.equal(context.MAX_FILES, 20);
  assert.equal(MSG.limit, "20 photos is the limit. Remove one to add another.");
  for (let serial = 2; serial <= 20; serial += 1) {
    const result = upload(store, { serial: String(serial).padStart(2, "0"), hhmm: "1222" });
    assert.equal(result.ok, true, "serial " + serial);
  }
  const blocked = upload(store, { serial: "01", hhmm: "1223", guestId: GUEST });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.code, "LIMIT");
  assert.equal(blocked.message, MSG.limit);
  const tooHigh = upload(memoryStore(), { serial: "21" });
  assert.equal(tooHigh.ok, false);
  assert.equal(tooHigh.code, "SERIAL");
});

test("refuses a second file in the same serial and a non-jpeg", () => {
  const store = memoryStore();
  upload(store);
  const again = upload(store, { hhmm: "1300" });
  assert.equal(again.code, "SERIAL");
  const text = upload(store, { serial: "02", base64: Buffer.from("hello").toString("base64") });
  assert.equal(text.message, MSG.unsupported);
  const huge = Buffer.concat([JPEG, Buffer.alloc(MAX_BYTES)]);
  const oversized = upload(store, { serial: "02", base64: huge.toString("base64") });
  assert.equal(oversized.message, MSG.size);
});

test("replace keeps the serial, trash frees it, and another guest cannot trash it", () => {
  const store = memoryStore();
  const created = upload(store);
  const replaced = handleReplace({
    guestId: GUEST,
    displayName: "Tanvir",
    serial: "09",
    hhmm: "1305",
    mimeType: "image/jpeg",
    base64: Buffer.from(JPEG).toString("base64"),
    fileId: created.file.id
  }, store);
  assert.equal(replaced.ok, true);
  assert.equal(replaced.file.serial, "01");
  assert.equal(replaced.file.name, "Tanvir_1305_01.jpg");
  assert.equal(store.files.filter((file) => !file.trashed).length, 1);
  const denied = handleTrash({ guestId: OTHER, fileId: replaced.file.id }, store);
  assert.equal(denied.message, MSG.guest);
  const removed = handleTrash({ guestId: GUEST, fileId: replaced.file.id }, store);
  assert.equal(removed.ok, true);
  const reused = upload(store, { displayName: "Tanvir", serial: "01", hhmm: "1400" });
  assert.equal(reused.file.name, "Tanvir_1400_01.jpg");
});

test("rename keeps each file's time and serial", () => {
  const store = memoryStore();
  const first = upload(store, { displayName: "Tanvir", serial: "01", hhmm: "1221" });
  const second = upload(store, { displayName: "Tanvir", serial: "02", hhmm: "1222" });
  const renamed = handleRename({
    guestId: GUEST,
    displayName: "Karim",
    files: [{ fileId: first.file.id }, { fileId: second.file.id }]
  }, store);
  assert.equal(renamed.ok, true);
  assert.equal(
    Array.from(renamed.files).map((file) => file.name).join(","),
    "Karim_1221_01.jpg,Karim_1222_02.jpg"
  );
});

test("a bad name does not write a file", () => {
  const store = memoryStore();
  const result = upload(store, { displayName: "!!!" });
  assert.equal(result.message, MSG.name);
  assert.equal(store.files.length, 0);
});

test("event totals count guests and photos in Drive", () => {
  const store = memoryStore();
  upload(store, { displayName: "Tanvir", serial: "01" });
  upload(store, { displayName: "Tanvir", serial: "02" });
  upload(store, { guestId: OTHER, displayName: "Karim", serial: "01" });
  const totals = handleEventStats({}, store);
  assert.equal(totals.ok, true);
  assert.equal(totals.users, 2);
  assert.equal(totals.images, 3);
});
