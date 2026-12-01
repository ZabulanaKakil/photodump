import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("build writes an Apps Script app that runs as the organiser", () => {
  execFileSync(process.execPath, ["build.mjs"], { cwd: root });
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "gas", "appsscript.json"), "utf8"));
  const page = fs.readFileSync(path.join(root, "gas", "Index.html"), "utf8");
  const code = fs.readFileSync(path.join(root, "gas", "Code.js"), "utf8");
  assert.equal(manifest.runtimeVersion, "V8");
  assert.equal(manifest.webapp.executeAs, "USER_DEPLOYING");
  assert.equal(manifest.webapp.access, "ANYONE_ANONYMOUS");
  assert.match(page, /webAppUrl/);
  assert.match(code, /1mNIlLCpXCSOqkrjbkXynRSZN1Uvf6as3/);
  assert.match(code, /function uploadFile/);
});
