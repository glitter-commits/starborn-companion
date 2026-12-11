// Phase 3A phone screenshots from the dev server (npm run dev), using the dev clock.
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";

const base = process.env.STARBORN_DEV_URL ?? "http://127.0.0.1:5173/";
const out = path.resolve(process.env.STARBORN_3A_OUT ?? "docs/screenshots");
const shots = [
  { name: "phone", width: 390, height: 844 },
  { name: "desktop", width: 1280, height: 900 },
];
const BANNED = /missed|unread|overdue|waiting|you were gone|while you were away|come back|\bstreak\b/i;

async function setClock(page, value) {
  await page.locator("#devWhen").waitFor();
  await page.locator("#devWhen").fill(value);
  await page.getByRole("button", { name: "Use this clock" }).click();
  await page.waitForLoadState("load");
  await page.locator("#devClock").waitFor();
}

async function hatchNamed(page, name) {
  if (await page.locator("#hatch").isHidden()) await page.getByRole("button", { name: "Hatch another" }).click();
  await page.locator("#fName").fill(name);
  await page.locator("#city").click();
  await page.locator("#city").fill("Melbourne");
  await page.locator("#cityList [role='option']").first().waitFor();
  await page.locator("#city").press("Enter");
  await page.locator("#cityChosen").waitFor();
  await page.getByRole("button", { name: "Hatch", exact: true }).click();
  await page.waitForFunction((expected) => document.querySelector("#cName")?.textContent === expected, name);
}

async function checkLayout(page, label) {
  const problems = await page.evaluate(() => {
    const dialog = document.querySelector("#phoneDialog");
    const box = dialog.getBoundingClientRect();
    const bad = [];
    for (const node of dialog.querySelectorAll("button, p, h2, h3, h4, li, figcaption span")) {
      const rect = node.getBoundingClientRect();
      if (rect.width === 0) continue;
      if (node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).overflowX !== "auto") bad.push(`overflow: ${node.textContent.slice(0, 40)}`);
      if (rect.left < box.left - 1 || rect.right > box.right + 1) bad.push(`outside: ${node.textContent.slice(0, 40)}`);
    }
    for (const button of dialog.querySelectorAll("button")) {
      const rect = button.getBoundingClientRect();
      if (rect.width > 0 && rect.height < 43.5) bad.push(`small target ${rect.height}: ${button.textContent}`);
    }
    return bad;
  });
  if (problems.length) throw new Error(`${label}: ${problems.join(" | ")}`);
  const text = await page.locator("#phoneDialog").innerText();
  if (BANNED.test(text)) throw new Error(`${label}: banned wording: ${text.match(BANNED)}`);
}

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
await mkdir(out, { recursive: true });
for (const theme of ["dark", "light"]) {
  for (const shot of shots) {
    const context = await browser.newContext({ viewport: { width: shot.width, height: shot.height }, deviceScaleFactor: 1, colorScheme: theme });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    await page.goto(`${base}?dev=1`, { waitUntil: "load" });
    await page.evaluate(() => localStorage.clear());
    await page.evaluate((value) => localStorage.setItem("starborn.theme", value), theme);
    await page.reload({ waitUntil: "load" });
    await setClock(page, "2026-06-01T02:00");
    await hatchNamed(page, "Nyx");
    await hatchNamed(page, "Io");
    await page.locator("#roster button", { hasText: "Nyx" }).click();
    await setClock(page, "2026-06-11T02:00");
    await page.locator("#devClock").evaluate((node) => { node.hidden = true; });
    const roster = await page.evaluate(() => localStorage.getItem("starborn.companions.v2"));
    // First open: no count at all.
    await page.locator("#phoneBtn").click();
    await page.locator("#phoneClock").waitFor();
    const first = await page.locator("#phoneCount").innerText();
    if (/since you last looked/.test(first)) throw new Error(`First open should show no count: ${first}`);
    await page.keyboard.press("Escape");
    const focused = await page.evaluate(() => document.activeElement?.id);
    if (focused !== "phoneBtn") throw new Error(`Focus went to ${focused}, not #phoneBtn`);
    const after = await page.evaluate(() => localStorage.getItem("starborn.companions.v2"));
    if (JSON.parse(after).list.length !== JSON.parse(roster).list.length) throw new Error("Roster changed");
    // Three days later: "N new since you last looked".
    await page.locator("#devClock").evaluate((node) => { node.hidden = false; });
    await setClock(page, "2026-06-14T09:00");
    await page.locator("#devClock").evaluate((node) => { node.hidden = true; });
    await page.locator("#phoneBtn").click();
    await page.locator("#phoneClock").waitFor();
    const count = await page.locator("#phoneCount").innerText();
    if (!/^\d+ new since you last looked$|^Nothing new since you last looked$/.test(count)) throw new Error(`Count line: ${count}`);
    console.log(theme, shot.name, "lock:", count);
    await checkLayout(page, "lock");
    const name = (scene) => path.join(out, `phone-${scene}-${shot.name}-${theme}.png`);
    await page.screenshot({ path: name("lock") });
    await page.getByRole("button", { name: "Unlock" }).click();
    await page.locator(".phone-apps").waitFor();
    await checkLayout(page, "home");
    await page.screenshot({ path: name("home") });
    for (const app of ["Notes", "Calendar", "Photos", "Wallet", "StarFeed"]) {
      await page.locator(`.phone-app`, { hasText: app }).click();
      await page.locator(".phone-app-title").waitFor();
      await checkLayout(page, app);
      if (theme === "dark" || app === "StarFeed") await page.screenshot({ path: name(app.toLowerCase()) });
      await page.locator("#phoneHome").click();
    }
    await page.locator("#phoneClose").click();
    if (errors.length) throw new Error(errors.join("\n"));
    await context.close();
  }
}
await browser.close();
console.log("3A phone screenshots ok");
