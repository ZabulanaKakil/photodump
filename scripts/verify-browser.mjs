import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "dev-uploads");
fs.mkdirSync(dir, { recursive: true });
const pngPath = path.join(dir, "pixel.png");
const heicPath = path.join(dir, "photo.heic");
fs.writeFileSync(pngPath, Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
));
fs.writeFileSync(heicPath, "not a photo");

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
const problems = [];
page.on("pageerror", (error) => problems.push(String(error)));

function jpgNames() {
  return fs.readdirSync(dir).filter((name) => name.endsWith(".jpg")).sort();
}

try {
  await page.goto("http://127.0.0.1:4173/");
  await page.waitForSelector("#count[data-saved]");

  await page.click("#send");
  await page.waitForSelector("#alert:not([hidden])");
  const nameAlert = (await page.textContent("#alert")).trim();
  if (nameAlert !== "Enter a name using letters or numbers.") problems.push("name alert: " + nameAlert);
  if (await page.getAttribute("#guest-name", "aria-invalid") !== "true") problems.push("name field was not marked invalid");

  await page.fill("#guest-name", "Tanvir");
  await page.setInputFiles("#gallery-input", heicPath);
  await page.waitForFunction(() => document.getElementById("alert").textContent.includes("not supported"));

  const picked = page.waitForEvent("filechooser");
  await page.locator("label.choice", { hasText: "Choose from gallery" }).click();
  await (await picked).setFiles([pngPath, pngPath]);
  await page.waitForSelector("[aria-label='Preview photo 2']");
  if (!(await page.textContent("#count")).startsWith("2 of 10")) problems.push("expected 2 photos");

  await page.click("[aria-label='Preview photo 1']");
  await page.waitForSelector("dialog[open]");
  if (!(await page.getAttribute("#preview-img", "src"))) problems.push("preview had no image");
  await page.click("#close-preview");
  await page.waitForSelector("#preview", { state: "hidden" });

  await page.click("[aria-label='Remove photo 2']");
  await page.waitForFunction(() => document.getElementById("count").textContent.startsWith("1 of 10"));
  await page.waitForFunction(() => document.getElementById("send").textContent.startsWith("Send "));

  const hit = await page.evaluate(() => {
    const send = document.getElementById("send");
    const box = send.getBoundingClientRect();
    const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return {
      id: top && top.id,
      shadow: getComputedStyle(send).boxShadow
    };
  });
  if (hit.id !== "send") problems.push("send covered by " + hit.id);
  if (!hit.shadow || hit.shadow === "none") problems.push("send has no shadow");

  await page.click("#send");
  await page.waitForFunction(() => {
    const caption = document.querySelector(".caption");
    return caption && /^Tanvir_\d{4}_01\.jpg$/.test(caption.textContent);
  });
  const savedName = (await page.textContent(".caption")).trim();

  await page.reload();
  await page.waitForFunction(() => {
    const caption = document.querySelector(".caption");
    return caption && /^Tanvir_\d{4}_01\.jpg$/.test(caption.textContent);
  });

  const chooserPromise = page.waitForEvent("filechooser", { timeout: 3000 }).catch(() => null);
  await page.click("[aria-label='Change photo 1']");
  const chooser = await chooserPromise;
  if (chooser) await chooser.setFiles(pngPath);
  else await page.setInputFiles("#replace-input", pngPath);
  await page.waitForFunction(() => document.getElementById("send").textContent === "Send changes");
  await page.click("#send");
  await page.waitForFunction(() => {
    const caption = document.querySelector(".caption");
    const send = document.getElementById("send");
    return send.getAttribute("aria-busy") === "false"
      && send.textContent === "Sent"
      && caption
      && /^Tanvir_\d{4}_01\.jpg$/.test(caption.textContent);
  });

  await page.fill("#guest-name", "Karim");
  await page.click("#send");
  await page.waitForFunction(() => {
    const caption = document.querySelector(".caption");
    return caption && /^Karim_\d{4}_01\.jpg$/.test(caption.textContent);
  });

  await page.mouse.move(0, 0);
  const onDisk = jpgNames();
  const karim = onDisk.filter((name) => /^Karim_\d{4}_01\.jpg$/.test(name));
  if (karim.length !== 1) problems.push("disk after rename: " + onDisk.join(", "));
  else {
    const bytes = fs.readFileSync(path.join(dir, karim[0]));
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) problems.push("saved file is not a jpeg");
  }
  const layout = await page.evaluate(() => {
    document.querySelector(".caption").scrollIntoView();
    const shell = document.querySelector(".shell").getBoundingClientRect();
    const input = getComputedStyle(document.getElementById("guest-name"));
    const send = getComputedStyle(document.getElementById("send"));
    const dock = document.querySelector(".dock").getBoundingClientRect();
    const caption = document.querySelector(".caption").getBoundingClientRect();
    const icon = document.querySelector(".icon-btn").getBoundingClientRect();
    return {
      shellWidth: Math.round(shell.width),
      inputSize: input.fontSize,
      sendBg: send.backgroundColor,
      captionBottom: Math.round(caption.bottom),
      dockTop: Math.round(dock.top),
      iconW: Math.round(icon.width),
      iconH: Math.round(icon.height),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
    };
  });
  if (layout.inputSize !== "16px") problems.push("input font " + layout.inputSize);
  if (layout.sendBg !== "rgb(126, 42, 42)" && layout.sendBg !== "rgb(100, 31, 31)") {
    problems.push("send color " + layout.sendBg);
  }
  if (layout.iconW < 44 || layout.iconH < 44) problems.push("icon target " + layout.iconW + "x" + layout.iconH);
  if (layout.captionBottom > layout.dockTop + 1) problems.push("caption sits under the dock");
  if (layout.overflow > 1) problems.push("horizontal overflow at 375");
  await page.screenshot({ path: path.join(dir, "verify-375.png"), fullPage: true });

  await page.setViewportSize({ width: 1280, height: 800 });
  const desktop = await page.evaluate(() => Math.round(document.querySelector(".shell").getBoundingClientRect().width));
  if (desktop !== 480) problems.push("desktop column " + desktop);
  await page.screenshot({ path: path.join(dir, "verify-desktop.png"), fullPage: true });

  await page.setViewportSize({ width: 320, height: 700 });
  const narrow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (narrow > 1) problems.push("horizontal overflow at 320");

  await page.setViewportSize({ width: 375, height: 812 });
  await page.check("input[type='checkbox']");
  await page.click("#delete-selected");
  await page.waitForFunction(() => document.getElementById("count").textContent.startsWith("0 of 10"));

  const paths = Array.from({ length: 11 }, () => pngPath);
  await page.setInputFiles("#gallery-input", paths);
  await page.waitForFunction(() => document.getElementById("alert").textContent.includes("10 photos is the limit"));
  if (!(await page.textContent("#count")).startsWith("10 of 10")) problems.push("limit did not keep 10");

  await page.goto("http://127.0.0.1:4173/#table");
  await page.waitForSelector("#qr svg");
  const cardUrl = (await page.textContent("#sheet-url")).trim();
  if (cardUrl !== "http://127.0.0.1:4173/") problems.push("qr url " + cardUrl);
  await page.screenshot({ path: path.join(dir, "verify-card.png"), fullPage: true });

  if (jpgNames().some((name) => /^Karim_\d{4}_01\.jpg$/.test(name))) {
    problems.push("deleted file still on disk");
  }
  if (savedName && !/^Tanvir_\d{4}_01\.jpg$/.test(savedName)) problems.push("first name " + savedName);
  console.log(JSON.stringify({ savedName, layout, desktop, diskBeforeDeleteChecked: true, problems }, null, 2));
} catch (error) {
  problems.push(String(error.stack || error));
  await page.screenshot({ path: path.join(dir, "verify-failed.png"), fullPage: true }).catch(() => {});
  console.log(JSON.stringify({ problems }, null, 2));
  process.exitCode = 1;
} finally {
  await browser.close();
}

if (problems.length) process.exitCode = 1;
