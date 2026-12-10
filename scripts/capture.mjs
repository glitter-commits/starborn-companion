import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";

const base = process.env.STARBORN_URL ?? "http://127.0.0.1:4173/";
const out = path.resolve("docs/screenshots");

const shots = [
  { name: "phone", width: 390, height: 844 },
  { name: "desktop", width: 1280, height: 900 },
];

async function prepareHatch(page) {
  await page.goto(base, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.locator("#fName").fill("Nyx");
  await page.locator("#city").fill("Melbourne");
  await page.locator("#cityList [role='option']").first().click();
  await page.locator("#cityChosen").waitFor();
}

async function hatch(page) {
  await page.getByRole("button", { name: "Hatch", exact: true }).click();
  await page.waitForFunction(() => document.querySelector("#cName")?.textContent === "Nyx");
  const why = await page.locator("#why").innerText();
  const mood = await page.locator("#mood").innerText();
  const character = await page.locator("#character").innerText();
  const positions = await page.locator("#positions").innerText();
  if (!mood.trim()) throw new Error("Mood was empty");
  if (!why.startsWith("Why they wrote:")) throw new Error(why);
  if (!character.includes("character")) throw new Error(character);
  if (!positions.includes("Rising")) throw new Error(positions);
  if ((await page.locator("#wheel svg").count()) !== 1) throw new Error("Chart wheel missing");
  const body = await page.locator("body").innerText();
  if (/miss you|missed you|\bdecay\b|come back/i.test(body)) throw new Error("Guilt copy on the page");
}

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

await mkdir(out, { recursive: true });

for (const theme of ["dark", "light"]) {
  for (const shot of shots) {
    const context = await browser.newContext({
      viewport: { width: shot.width, height: shot.height },
      deviceScaleFactor: 1,
      colorScheme: theme,
    });
    await context.addInitScript((value) => {
      localStorage.setItem("starborn.theme", value);
    }, theme);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    await prepareHatch(page);
    const applied = await page.evaluate(() => document.documentElement.dataset.theme);
    if (applied !== theme) throw new Error(`Expected ${theme}, got ${applied}`);
    await page.screenshot({ path: path.join(out, `hatch-${shot.name}-${theme}.png`), fullPage: true });
    await hatch(page);
    await page.screenshot({ path: path.join(out, `mood-${shot.name}-${theme}.png`), fullPage: true });
    if (theme === "dark" && shot.name === "desktop") {
      await page.locator("#skyDate").evaluate((input) => {
        input.value = "2026-07-10";
        input.dispatchEvent(new Event("change", { bubbles: true }));
      });
      await page.locator("#retroNote").waitFor({ state: "visible" });
      const message = await page.locator("#message").innerText();
      if (!message.includes("walking backwards")) throw new Error(message);
      await page.screenshot({ path: path.join(out, "mood-retrograde-desktop-dark.png"), fullPage: true });
    }
    if (errors.length > 0) throw new Error(errors.join("\n"));
    await context.close();
  }
}

const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();
await prepareHatch(page);
await hatch(page);
const beforeTheme = await page.evaluate(() => document.documentElement.dataset.theme);
await page.locator("#themeToggle").click();
const flipped = await page.evaluate(() => document.documentElement.dataset.theme);
if (flipped === beforeTheme) throw new Error("Theme toggle did not change the theme");
await page.getByRole("button", { name: "Hatch another" }).click();
await page.locator("#fName").fill("Io");
await page.locator("#city").fill("Perth");
await page.locator("#cityList [role='option']").first().click();
await page.getByRole("button", { name: "Hatch", exact: true }).click();
await page.waitForFunction(() => document.querySelector("#cName")?.textContent === "Io");
const names = await page.locator("#roster button").allInnerTexts();
if (!names.includes("Nyx") || !names.includes("Io")) throw new Error(names.join(","));
await page.locator("#roster button", { hasText: "Nyx" }).click();
await page.waitForFunction(() => document.querySelector("#cName")?.textContent === "Nyx");
await page.getByRole("button", { name: "Let them go" }).click();
await page.getByRole("button", { name: "Keep them" }).click();
await page.waitForFunction(() => document.querySelector("#cName")?.textContent === "Nyx");
await page.getByRole("button", { name: "Let them go" }).click();
await page.locator("#confirmYes").click();
await page.waitForFunction(() => document.querySelector("#cName")?.textContent === "Io");
await browser.close();
console.log("screenshots and checks ok");
