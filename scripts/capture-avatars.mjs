// Big Three avatar screenshots (A+B Hybrid, 3 shades per element, 36 charms) from the dev server (npm run dev), using the dev clock.
// Checks: no console errors, WebGL room renders, shade and charm picks update the avatar and persist in starborn.avatar.v1,
// starborn.companions.v2 is never changed, and the flat view shows the same companion.
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";

const base = process.env.STARBORN_DEV_URL ?? "http://127.0.0.1:5173/";
const out = path.resolve(process.env.STARBORN_AVATAR_OUT ?? "docs/screenshots/avatars");
const BANNED = /missed|unread|overdue|waiting|you were gone|while you were away|come back|\bstreak\b/i;

async function setClock(page, value) {
  await page.locator("#devWhen").waitFor();
  await page.locator("#devWhen").fill(value);
  await page.getByRole("button", { name: "Use this clock" }).click();
  await page.waitForLoadState("load");
  await page.locator("#devClock").waitFor();
}

async function hatchNamed(page, name, city, born) {
  if (await page.locator("#hatch").isHidden()) await page.getByRole("button", { name: "Hatch another" }).click();
  await page.locator("#fName").fill(name);
  await page.locator("#city").click();
  await page.locator("#city").fill(city);
  await page.locator("#cityList [role='option']").first().waitFor();
  await page.locator("#city").press("Enter");
  await page.locator("#cityChosen").waitFor();
  await page.getByLabel("Pick a moment").check();
  await page.locator("#fDate").fill(born[0]);
  await page.locator("#fTime").fill(born[1]);
  await page.getByRole("button", { name: "Hatch", exact: true }).click();
  await page.waitForFunction((expected) => document.querySelector("#cName")?.textContent === expected, name);
}

async function openRoom(page, expectMode) {
  await page.locator("#homeShow").click();
  await page.locator("#homeStage[data-mode]").waitFor();
  const mode = await page.locator("#homeStage").getAttribute("data-mode");
  if (mode !== expectMode) throw new Error("expected " + expectMode + ", got " + mode);
  await page.waitForFunction(() => !document.querySelector(".home-loading"), null, { timeout: 15000 });
  await page.waitForTimeout(700);
}

const CLOCKS = ["2026-06-11T13:30", "2026-06-11T10:00", "2026-06-12T18:00", "2026-06-13T20:00", "2026-06-14T08:00", "2026-06-15T15:00"];
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
for (const shot of [{ name: "desktop", width: 1280, height: 1000 }, { name: "phone", width: 390, height: 844 }]) {
  const context = await browser.newContext({ viewport: { width: shot.width, height: shot.height }, deviceScaleFactor: 2, colorScheme: "dark" });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  await page.goto(base + "?dev=1", { waitUntil: "load" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "load" });
  await setClock(page, "2026-06-01T02:00");
  await hatchNamed(page, "Nyx", "Melbourne", ["1999-04-20", "07:30"]);
  await hatchNamed(page, "Io", "Perth", ["2001-06-15", "11:00"]);
  await hatchNamed(page, "Ari", "Singapore", ["1998-10-03", "22:10"]);
  await page.locator("#roster button", { hasText: "Nyx" }).click();
  let home = false;
  for (const clock of CLOCKS) {
    await page.locator("#devClock").evaluate((node) => { node.hidden = false; });
    await setClock(page, clock);
    await page.locator("#devClock").evaluate((node) => { node.hidden = true; });
    await openRoom(page, "3d");
    if ((await page.locator("canvas.home-canvas").getAttribute("data-avatar")) === "home") { home = true; console.log(shot.name, "home at", clock); break; }
  }
  if (!home) throw new Error("no home time found");
  const before = await page.evaluate(() => localStorage.getItem("starborn.companions.v2"));
  await page.locator("#homeCard").scrollIntoViewIfNeeded();
  await page.locator("#homeCard").screenshot({ path: path.join(out, "avatar-" + shot.name + "-3d-default.png") });

  // Shade: pick the second swatch of the first group, then a charm from another sign.
  const firstGroup = page.locator(".shade-group:has(.shade-swatch)").first();
  const swatch = firstGroup.locator(".shade-swatch").nth(1);
  const swatchLabel = await swatch.getAttribute("aria-label");
  await swatch.click();
  const pressed = await swatch.getAttribute("aria-pressed");
  if (pressed !== "true") throw new Error("swatch not pressed");
  const own = page.locator(".charm-row .charm-choice");
  if ((await own.count()) !== 3) throw new Error("expected 3 own charms");
  await own.nth(1).click();
  await page.waitForTimeout(500);
  await page.locator("#homeCard").screenshot({ path: path.join(out, "avatar-" + shot.name + "-3d-shade-and-charm.png") });
  await page.locator(".charm-all > summary").click();
  const total = await page.locator(".charm-choice").count();
  if (total !== 36) throw new Error("expected 36 charm buttons, got " + total);
  await page.locator(".charm-all .charm-choice").nth(7).click();
  await page.waitForTimeout(500);
  await page.locator("#homeCard").screenshot({ path: path.join(out, "avatar-" + shot.name + "-3d-all-charms.png") });
  // Moon head: Animal. Sun body: Element colour.
  await page.locator(".mode-choice[data-mode='head'][data-value='animal']").click();
  await page.waitForTimeout(400);
  await page.locator("#homeCard").screenshot({ path: path.join(out, "avatar-" + shot.name + "-3d-animal-head.png") });
  await page.locator(".mode-choice[data-mode='body'][data-value='minimal']").click();
  await page.waitForTimeout(400);
  await page.locator("#homeCard").screenshot({ path: path.join(out, "avatar-" + shot.name + "-3d-animal-head-element-body.png") });
  const saved = await page.evaluate(() => localStorage.getItem("starborn.avatar.v1"));
  const savedJson = JSON.parse(saved);
  if (savedJson.headMode !== "animal" || savedJson.bodyMode !== "minimal") throw new Error("modes not saved: " + saved);
  console.log(shot.name, "swatch:", swatchLabel, "saved:", saved);
  if (!saved || !JSON.parse(saved).charms || Object.keys(JSON.parse(saved).charms).length < 1) throw new Error("avatar save missing");

  // Persists across a reload.
  await page.reload({ waitUntil: "load" });
  await page.locator("#homeShow").click();
  await page.locator("#homeStage[data-mode]").waitFor();
  await page.waitForFunction(() => !document.querySelector(".home-loading"), null, { timeout: 15000 });
  const afterReload = await page.locator(".shade-group:has(.shade-swatch)").first().locator(".shade-swatch").nth(1).getAttribute("aria-pressed");
  const charmPressed = await page.locator(".charm-choice[aria-pressed='true']").count();
  if (afterReload !== "true" || charmPressed < 1) throw new Error("picks did not restore");
  if ((await page.locator(".mode-choice[data-mode='head'][data-value='animal']").getAttribute("aria-pressed")) !== "true") throw new Error("head mode did not restore");
  if ((await page.locator(".mode-choice[data-mode='body'][data-value='minimal']").getAttribute("aria-pressed")) !== "true") throw new Error("body mode did not restore");

  // Flat view shows the same companion.
  await page.locator("#homeFlat").click();
  await page.locator("#homeStage[data-mode='2d']").waitFor();
  await page.waitForTimeout(300);
  const flatAvatar = await page.locator(".home-flat").getAttribute("data-avatar");
  if (flatAvatar !== "home") throw new Error("flat view lost the avatar");
  await page.locator("#homeCard").screenshot({ path: path.join(out, "avatar-" + shot.name + "-2d-flat.png") });
  await page.locator("#homeFlat").click();
  await page.locator("#homeStage[data-mode='3d']").waitFor();

  // Other companions.
  for (const name of ["Io", "Ari"]) {
    await page.locator("#roster button", { hasText: name }).click();
    await page.waitForTimeout(900);
    await page.waitForFunction(() => !document.querySelector(".home-loading"), null, { timeout: 15000 });
    await page.locator("#homeCard").screenshot({ path: path.join(out, "avatar-" + shot.name + "-3d-" + name.toLowerCase() + ".png") });
  }
  const text = await page.locator("#homeCard").innerText();
  if (BANNED.test(text)) throw new Error("banned wording: " + text.match(BANNED));
  const after = await page.evaluate(() => localStorage.getItem("starborn.companions.v2"));
  if (JSON.stringify(JSON.parse(after).list.map((c) => c.id)) !== JSON.stringify(JSON.parse(before).list.map((c) => c.id))) throw new Error("companion list changed");
  if (errors.length) throw new Error(errors.join("\n"));
  console.log(shot.name, "ok, zero console errors");
  await context.close();
}
await browser.close();
console.log("avatar screenshots ok");
