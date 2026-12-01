import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(root, "src");
const uploadDir = path.join(root, "dev-uploads");
const port = 4173;

const context = vm.createContext({ Math, Date, JSON, String, Object });
vm.runInContext(fs.readFileSync(path.join(src, "shared.js"), "utf8"), context);

fs.mkdirSync(uploadDir, { recursive: true });
const records = [];

const store = {
  listFiles() {
    return records.filter((file) => !file.trashed).map((file) => ({ ...file }));
  },
  createFile(spec) {
    const id = "local-" + (records.length + 1);
    records.push({
      id,
      name: spec.name,
      description: spec.description,
      trashed: false,
      bytes: Buffer.from(spec.bytes)
    });
    fs.writeFileSync(path.join(uploadDir, spec.name), Buffer.from(spec.bytes));
    return { id, name: spec.name };
  },
  updateFile(id, spec) {
    const file = records.find((item) => item.id === id);
    const previous = file.name;
    file.name = spec.name;
    file.description = spec.description;
    fs.writeFileSync(path.join(uploadDir, spec.name), Buffer.from(file.bytes));
    if (previous !== spec.name) {
      const oldPath = path.join(uploadDir, previous);
      if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    }
  },
  trashFile(id) {
    const file = records.find((item) => item.id === id);
    file.trashed = true;
    const kept = records.some((item) => !item.trashed && item.name === file.name);
    const disk = path.join(uploadDir, file.name);
    if (!kept && fs.existsSync(disk)) fs.unlinkSync(disk);
  },
  decode(b64) {
    const bytes = Buffer.from(String(b64 || ""), "base64");
    return bytes.length ? bytes : null;
  },
  now() {
    return new Date().toISOString();
  }
};

const handlers = {
  uploadFile: context.handleUpload,
  replaceFile: context.handleReplace,
  trashFile: context.handleTrash,
  renameSet: context.handleRename,
  eventStats: context.handleEventStats
};

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg"
};

function send(res, status, body, type) {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 12_000_000) {
        reject(new Error("too-large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  if (req.method === "POST" && url.pathname.startsWith("/api/")) {
    const name = url.pathname.slice(5);
    const handler = handlers[name];
    if (!handler) {
      send(res, 404, JSON.stringify({ ok: false, code: "DRIVE", message: context.MSG.sendFail }), "application/json");
      return;
    }
    try {
      const body = JSON.parse(await readBody(req) || "{}");
      const result = handler(body, store);
      send(res, 200, JSON.stringify(result), "application/json");
    } catch (error) {
      send(res, 200, JSON.stringify({ ok: false, code: "DRIVE", message: context.MSG.sendFail }), "application/json");
    }
    return;
  }
  if (req.method !== "GET") {
    send(res, 405, "Method not allowed", "text/plain");
    return;
  }
  const requested = url.pathname === "/" ? "/index.html" : url.pathname;
  const filePath = path.normalize(path.join(src, requested));
  if (!filePath.startsWith(src)) {
    send(res, 403, "Forbidden", "text/plain");
    return;
  }
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    send(res, 404, "Not found", "text/plain");
    return;
  }
  send(res, 200, fs.readFileSync(filePath), types[path.extname(filePath)] || "application/octet-stream");
});

server.listen(port, "127.0.0.1", () => {
  console.log("Photo drop preview at http://127.0.0.1:" + port);
});
