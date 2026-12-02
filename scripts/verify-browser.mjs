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
  await page.waitForSelector("#welcome[open]");
  await page.waitForSelector("#count[data-saved]");

  await page.waitForFunction(() => /^\d+$/.test(document.getElementById("rail-users").textContent || ""));
  if (await page.evaluate(() => document.getElementById("event-toast").classList.contains("is-shown"))) {
    problems.push("event toast opened over the welcome card");
  }

  const welcomeCopy = await page.locator("#welcome-rules li").allTextContents();
  if (welcomeCopy.length !== 4) problems.push("welcome rules: " + welcomeCopy.length);
  if (!/photo collection app/i.test(welcomeCopy[0] || "")) problems.push("welcome rule 1");
  if (!/10 best pictures/i.test(welcomeCopy[1] || "")) problems.push("welcome rule 2");
  if (!/Enter your name/i.test(welcomeCopy[2] || "")) problems.push("welcome rule 3");
  if (!/Save changes/i.test(welcomeCopy[3] || "")) problems.push("welcome rule 4");

  await page.click("#welcome-start");
  await page.waitForFunction(() => document.getElementById("welcome-name").getAttribute("aria-invalid") === "true");
  if (!(await page.evaluate(() => document.getElementById("welcome").open))) problems.push("welcome closed with an empty name");
  await page.fill("#welcome-name", "!!!");
  await page.click("#welcome-start");
  if (!(await page.evaluate(() => document.getElementById("welcome").open))) problems.push("welcome closed with a name the app cannot use");
  await page.keyboard.press("Escape");
  if (!(await page.evaluate(() => document.getElementById("welcome").open))) problems.push("escape closed the welcome");
  await page.mouse.click(8, 8);
  if (!(await page.evaluate(() => document.getElementById("welcome").open))) problems.push("backdrop closed the welcome");
  await page.focus("#welcome-start");
  await page.keyboard.press("Tab");
  const tabbed = await page.evaluate(() => document.activeElement && document.activeElement.id);
  if (tabbed !== "welcome-name") problems.push("tab left the welcome at " + tabbed);
  await page.keyboard.press("Shift+Tab");
  const shifted = await page.evaluate(() => document.activeElement && document.activeElement.id);
  if (shifted !== "welcome-start") problems.push("shift-tab left the welcome at " + shifted);

  const word = await page.evaluate(() => {
    const el = document.querySelector(".save-changes-word");
    const style = getComputedStyle(el);
    return {
      weight: style.fontWeight,
      image: style.backgroundImage
    };
  });
  if (word.weight !== "700" && word.weight !== "bold") problems.push("save changes word weight " + word.weight);
  if (!word.image || word.image === "none") problems.push("save changes word has no colour gradient");

  await page.fill("#welcome-name", "Tanvir");
  await page.click("#welcome-start");
  await page.waitForFunction(() => !document.getElementById("welcome").open);
  if ((await page.inputValue("#guest-name")) !== "Tanvir") problems.push("welcome name was not copied to the page");
  const savedWelcome = await page.evaluate(() => JSON.parse(localStorage.getItem("photodrop-welcome") || "null"));
  if (!savedWelcome || savedWelcome.done !== true || savedWelcome.displayName !== "Tanvir") {
    problems.push("welcome memory " + JSON.stringify(savedWelcome));
  }
  const saveButton = await page.evaluate(() => {
    const send = document.getElementById("send");
    const style = getComputedStyle(send);
    return {
      label: send.textContent,
      weight: style.fontWeight,
      image: style.backgroundImage
    };
  });
  await page.waitForFunction(() => document.getElementById("event-toast").classList.contains("is-shown"));
  const toastFit = await page.evaluate(() => {
    function rect(el) { return el.getBoundingClientRect(); }
    function overlaps(a, b) {
      return a.bottom > b.top + 1 && a.top < b.bottom - 1 && a.right > b.left + 1 && a.left < b.right - 1;
    }
    const toast = rect(document.querySelector(".event-toast-card"));
    const empty = document.querySelector(".empty p");
    const title = document.querySelector("#app h1");
    const send = document.getElementById("send");
    return {
      top: Math.round(toast.top),
      empty: empty ? overlaps(toast, rect(empty)) : false,
      title: title ? overlaps(toast, rect(title)) : false,
      send: overlaps(toast, rect(send)),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
    };
  });
  if (toastFit.top > 24) problems.push("event toast is not at the top: " + toastFit.top);
  if (toastFit.empty) problems.push("event toast covers the empty state");
  if (toastFit.title) problems.push("event toast covers the title");
  if (toastFit.send) problems.push("event toast covers save");
  if (toastFit.overflow > 1) problems.push("toast overflow at 375");
  const railAt375 = await page.evaluate(() => {
    function rect(el) { return el.getBoundingClientRect(); }
    function overlaps(a, b) {
      return a.bottom > b.top + 1 && a.top < b.bottom - 1 && a.right > b.left + 1 && a.left < b.right - 1;
    }
    const rail = rect(document.querySelector(".rail"));
    const empty = rect(document.querySelector(".empty p"));
    const toast = rect(document.querySelector(".event-toast-card"));
    return {
      railEmpty: overlaps(rail, empty),
      railToast: overlaps(rail, toast),
      vertical: rail.height > rail.width
    };
  });
  if (railAt375.railEmpty) problems.push("side rail covers the empty state at 375");
  if (railAt375.railToast) problems.push("side rail covers the toast at 375");
  if (!railAt375.vertical) problems.push("side rail is not a vertical stack at 375");
  await page.setViewportSize({ width: 320, height: 640 });
  const narrowToast = await page.evaluate(() => {
    function rect(el) { return el.getBoundingClientRect(); }
    function overlaps(a, b) {
      return a.bottom > b.top + 1 && a.top < b.bottom - 1 && a.right > b.left + 1 && a.left < b.right - 1;
    }
    const toast = rect(document.querySelector(".event-toast-card"));
    const empty = rect(document.querySelector(".empty p"));
    return {
      overlap: overlaps(toast, empty),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      emptyTop: Math.round(empty.top),
      toastBottom: Math.round(toast.bottom)
    };
  });
  if (narrowToast.overlap) problems.push("event toast covers the empty state at 320");
  if (narrowToast.overflow > 1) problems.push("toast overflow at 320");
  const railAt320 = await page.evaluate(() => {
    function rect(el) { return el.getBoundingClientRect(); }
    function overlaps(a, b) {
      return a.bottom > b.top + 1 && a.top < b.bottom - 1 && a.right > b.left + 1 && a.left < b.right - 1;
    }
    const rail = rect(document.querySelector(".rail"));
    const empty = rect(document.querySelector(".empty p"));
    return {
      railEmpty: overlaps(rail, empty),
      vertical: rail.height > rail.width,
      emptyRight: Math.round(empty.right),
      railLeft: Math.round(rail.left)
    };
  });
  if (railAt320.railEmpty) problems.push("side rail covers the empty state at 320");
  if (!railAt320.vertical) problems.push("side rail is not a vertical stack at 320");
  if (railAt320.emptyRight > railAt320.railLeft) problems.push("empty state runs under the side rail");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.click("#event-toast-dismiss");
  await page.waitForFunction(() => !document.getElementById("event-toast").classList.contains("is-shown"));

  if (saveButton.label !== "Save changes") problems.push("save label " + saveButton.label);
  if (saveButton.weight !== "700" && saveButton.weight !== "bold") problems.push("save button weight " + saveButton.weight);
  if (!saveButton.image || saveButton.image === "none") problems.push("save button has no colour gradient");

  await page.reload();
  await page.waitForSelector("#count[data-saved]");
  if (await page.evaluate(() => document.getElementById("welcome").open)) problems.push("welcome showed again after it was confirmed");
  if ((await page.inputValue("#guest-name")) !== "Tanvir") problems.push("name did not stay after reload");
  await page.fill("#guest-name", "");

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
  await page.waitForFunction(() => document.getElementById("send").textContent === "Save changes");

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
  await page.waitForFunction(() => document.getElementById("send").textContent === "Save changes");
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
  if (layout.sendBg !== "rgb(26, 115, 232)") problems.push("send color " + layout.sendBg);
  if (layout.iconW > 22 || layout.iconH > 22) problems.push("icon too big " + layout.iconW + "x" + layout.iconH);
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
