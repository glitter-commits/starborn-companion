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
  if (!why.trim()) throw new Error("Daily text reason was empty");
  if ((await page.locator(".text-phone-kicker").innerText()) !== "Why they reached out:") throw new Error("Daily text heading missing");
  if (!character.includes("walks the island either way. The story doesn't wait.")) throw new Error(character);
  if (!positions.includes("Rising")) throw new Error(positions);
  if ((await page.locator("#wheel svg").count()) !== 1) throw new Error("Chart wheel missing");
  const body = await page.locator("body").innerText();
  if (/miss you|missed you|\bdecay\b|come back/i.test(body)) throw new Error("Guilt copy on the page");
  await assertSkyMatchesMelbourne(page);
  await assertSignsStayWhole(page);
}

async function assertSkyMatchesMelbourne(page) {
  // The birth line is formatted in the companion's zone. The sky date's value
  // is that same civil day. A US-locale date input paints YYYY-MM-DD as
  // MM/DD/YYYY, so 2026-12-10 looks like 12/10/2026. The old bug stored the
  // machine's UTC day (10 Dec) while Melbourne was already 11 Dec.
  const skyValue = await page.locator("#skyDate").inputValue();
  const born = await page.locator("#cBorn").innerText();
  const melbourne = await page.evaluate(() => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Australia/Melbourne",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const part = (type) => parts.find((item) => item.type === type)?.value ?? "";
    return `${part("year")}-${part("month")}-${part("day")}`;
  });
  if (skyValue !== melbourne) {
    throw new Error(`#skyDate value ${skyValue} is not Melbourne's day ${melbourne}. Born line: ${born}`);
  }
}

async function assertSignsStayWhole(page) {
  const overflow = await page.locator(".big3 b").evaluateAll((nodes) => nodes.filter((node) => node.scrollWidth > node.clientWidth + 1).map((node) => node.textContent));
  if (overflow.length > 0) throw new Error(`Sign names overflow: ${overflow.join(", ")}`);
}

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

await mkdir(out, { recursive: true });

if (process.env.SKIP_PHASE1 === "1") {
  await phase2(browser);
  await browser.close();
  console.log("phase 2 screenshots ok");
  process.exit(0);
}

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
    if (shot.name === "phone") {
      await page.setViewportSize({ width: 360, height: 844 });
      await assertSignsStayWhole(page);
      await page.setViewportSize({ width: shot.width, height: shot.height });
    }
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
await page.locator("#letGo").click();
await page.getByRole("button", { name: "Cancel" }).click();
await page.waitForFunction(() => document.querySelector("#cName")?.textContent === "Nyx");
await page.locator("#letGo").click();
await page.locator("#letGoConfirm").click();
await page.waitForFunction(() => document.querySelector("#cName")?.textContent === "Io");
await phase2(browser);
await browser.close();
console.log("screenshots and checks ok");

async function setClock(page, value) {
  await page.locator("#devWhen").waitFor();
  await page.locator("#devWhen").fill(value);
  await page.getByRole("button", { name: "Use this clock" }).click();
  await page.waitForLoadState("load");
  await page.locator("#devClock").waitFor();
}

async function hatchNamed(page, name) {
  if (await page.locator("#hatch").isHidden()) {
    await page.getByRole("button", { name: "Hatch another" }).click();
  }
  await page.locator("#fName").fill(name);
  await page.locator("#city").click();
  await page.locator("#city").fill("Melbourne");
  await page.locator("#cityList [role='option']").first().waitFor();
  await page.locator("#city").press("Enter");
  await page.locator("#cityChosen").waitFor();
  await page.getByRole("button", { name: "Hatch", exact: true }).click();
  await page.waitForFunction((expected) => document.querySelector("#cName")?.textContent === expected, name);
}

async function shootLife(browser, theme, shot, scene, prepare) {
  const context = await browser.newContext({
    viewport: { width: shot.width, height: shot.height },
    deviceScaleFactor: 1,
    colorScheme: theme,
  });
  await context.addInitScript((value) => {
    localStorage.setItem("starborn.theme", value);
  }, theme);
  const page = await context.newPage();
  await page.goto("http://127.0.0.1:5173/?dev=1", { waitUntil: "load" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "load" });
  await page.evaluate((value) => localStorage.setItem("starborn.theme", value), theme);
  await prepare(page);
  await page.locator("#devClock").evaluate((node) => {
    node.hidden = true;
  });
  await page.locator("#statusLine").waitFor();
  const status = await page.locator("#statusLine").innerText();
  if (!status.trim()) throw new Error("Status line was empty");
  await page.screenshot({ path: path.join(out, `${scene}-${shot.name}-${theme}.png`), fullPage: true });
  await context.close();
}

async function phase2(browser) {
  const scenes = [
    ["diary", async (page) => {
      await setClock(page, "2026-06-01T02:00");
      await hatchNamed(page, "Nyx");
      await hatchNamed(page, "Io");
      await setClock(page, "2026-06-11T02:00");
      await page.locator("#cName").waitFor();
      if ((await page.locator(".gossip").count()) === 0) throw new Error("Diary never showed gossip");
    }],
    ["milestone", async (page) => {
      await setClock(page, "2026-01-01T02:00");
      await hatchNamed(page, "Nyx");
      await setClock(page, "2026-01-19T02:00");
      await page.locator("#goalTitle").waitFor();
      const steps = await page.locator("#milestones li[data-state='now']").count();
      if (steps !== 1) throw new Error("Expected one milestone in progress");
      if (await page.locator("#celebration").isVisible()) throw new Error("Mid-progress should not celebrate a finished goal");
    }],
    ["goal-done", async (page) => {
      await setClock(page, "2026-01-01T02:00");
      await hatchNamed(page, "Nyx");
      await setClock(page, "2026-05-01T02:00");
      await page.locator("#celebration").waitFor({ state: "visible" });
    }],
  ];
  for (const [scene, prepare] of scenes) {
    for (const theme of ["dark", "light"]) {
      for (const shot of shots) {
        await shootLife(browser, theme, shot, scene, prepare);
      }
    }
  }
}
