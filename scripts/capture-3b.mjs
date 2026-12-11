// Phase 3B Sky & Room / Shared Sky screenshots from the dev server (npm run dev), using the dev clock.
// Checks: the 3D chunk is not requested on first load, no console errors, companion saves untouched,
// birth-place wording, and the 2D fallback with WebGL disabled.
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";

const base = process.env.STARBORN_DEV_URL ?? "http://127.0.0.1:5173/";
const out = path.resolve(process.env.STARBORN_3B_OUT ?? "docs/screenshots");
const ILANDS = /Where Worlds Meet|World We Share/i;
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

const variants = [
  { label: "webgl", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] },
  { label: "nowebgl", args: ["--disable-webgl", "--disable-3d-apis"] },
];
await mkdir(out, { recursive: true });
for (const variant of variants) {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", ...variant.args] });
  const themes = variant.label === "webgl" ? ["dark", "light"] : ["dark", "light"];
  const sizes = variant.label === "webgl" ? [{ name: "phone", width: 390, height: 844 }, { name: "desktop", width: 1280, height: 900 }] : [{ name: "phone", width: 390, height: 844 }];
  for (const theme of themes) {
    for (const shot of sizes) {
      const context = await browser.newContext({ viewport: { width: shot.width, height: shot.height }, deviceScaleFactor: 2, colorScheme: theme });
      const page = await context.newPage();
      const errors = [];
      const requested = [];
      page.on("pageerror", (error) => errors.push(String(error)));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
      page.on("request", (request) => requested.push(request.url()));
      await page.goto(`${base}?dev=1`, { waitUntil: "load" });
      await page.evaluate(() => localStorage.clear());
      await page.evaluate((value) => localStorage.setItem("starborn.theme", value), theme);
      await page.reload({ waitUntil: "load" });
      await setClock(page, "2026-06-01T02:00");
      await hatchNamed(page, "Nyx", "Melbourne", ["1999-04-20", "07:30"]);
      await hatchNamed(page, "Io", "Perth", ["2001-06-15", "11:00"]);
      await hatchNamed(page, "Ari", "Singapore", ["1998-10-03", "22:10"]);
      await page.locator("#roster button", { hasText: "Nyx" }).click();
      await setClock(page, "2026-06-11T13:30");
      await page.locator("#devClock").evaluate((node) => { node.hidden = true; });
      await page.waitForTimeout(300);
      if (requested.some((url) => /scene3d|roomView|node_modules\/three|\/three\//.test(url))) throw new Error("3D code requested before the player opened Sky & Room");
      const before = await page.evaluate(() => localStorage.getItem("starborn.companions.v2"));
      const name = (scene) => path.join(out, `3b-${scene}-${shot.name}-${theme}${variant.label === "nowebgl" ? "-fallback" : ""}.png`);

      await page.locator("#homeShow").click();
      await page.locator("#homeStage[data-mode]").waitFor();
      const mode = await page.locator("#homeStage").getAttribute("data-mode");
      if (variant.label === "webgl" && mode !== "3d") throw new Error(`expected 3d, got ${mode}`);
      if (variant.label === "nowebgl" && mode !== "2d") throw new Error(`expected 2d fallback, got ${mode}`);
      await page.waitForFunction(() => !document.querySelector(".home-loading"), null, { timeout: 15000 });
      await page.waitForTimeout(800);
      await page.locator("#homeCard").scrollIntoViewIfNeeded();
      await page.locator("#homeCard").screenshot({ path: name("room") });

      await page.locator("#globeTab").click();
      await page.locator("#homeStage[data-view='globe']").waitFor();
      await page.waitForFunction(() => !document.querySelector(".home-loading"), null, { timeout: 15000 });
      await page.waitForTimeout(800);
      const side = await page.locator("#homeSide").innerText();
      if (!/Birth places/.test(side) || !/Born in Melbourne, Australia/.test(side)) throw new Error(`globe side text: ${side}`);
      await page.locator(".home-pin-button", { hasText: "Io" }).click();
      await page.locator("#pinCard", { hasText: "Visit Io" }).waitFor();
      await page.locator("#homeCard").screenshot({ path: name("globe") });

      const text = await page.locator("#homeCard").innerText();
      if (ILANDS.test(text)) throw new Error("iLands wording on screen");
      if (BANNED.test(text)) throw new Error(`banned wording: ${text.match(BANNED)}`);
      const after = await page.evaluate(() => localStorage.getItem("starborn.companions.v2"));
      if (after !== before) throw new Error("Opening Sky & Room / Shared Sky changed the companion save");

      if (variant.label === "webgl" && shot.name === "phone") {
        // Flat view toggle, then the hub buttons.
        await page.locator("#homeFlat").click();
        await page.locator("#homeStage[data-mode='2d']").waitFor();
        await page.locator("#homeCard").screenshot({ path: name("globe-flat") });
        await page.locator("#roomTab").click();
        await page.locator("#homeStage[data-view='room'][data-mode='2d']").waitFor();
        await page.locator("#homeCard").screenshot({ path: name("room-flat") });
        await page.locator("#hubPhone").click();
        await page.locator("#phoneClock").waitFor();
        await page.keyboard.press("Escape");
        await page.locator("#hubGoal").click();
        if (theme === "dark") {
          // Claude's 3A follow-ups: lock "more inside" line and the filled home screen.
          await page.locator("#devClock").evaluate((node) => { node.hidden = false; });
          await setClock(page, "2026-06-18T09:00");
          await page.locator("#devClock").evaluate((node) => { node.hidden = true; });
          await page.locator("#phoneBtn").click();
          await page.locator("#phoneClock").waitFor();
          await page.screenshot({ path: path.join(out, `3a-followup-lock-${theme}.png`) });
          console.log("lock:", await page.locator("#phoneCount").innerText(), "|", (await page.locator("#phoneMore").count()) ? await page.locator("#phoneMore").innerText() : "(no more line)");
          await page.getByRole("button", { name: "Unlock" }).click();
          await page.locator("#phoneLatest").waitFor();
          await page.screenshot({ path: path.join(out, `3a-followup-home-${theme}.png`) });
          await page.locator("#phoneClose").click();
        }
      }
      if (errors.length) throw new Error(errors.join("\n"));
      console.log(variant.label, theme, shot.name, "ok", mode);
      await context.close();
    }
  }
  await browser.close();
}
console.log("3B screenshots ok");
