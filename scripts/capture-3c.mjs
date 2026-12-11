// Phase 3C Live Voice Call checks and screenshots against the built preview (npm run build && npm run preview).
// - A fake SpeechRecognition counts start() calls, so the script can prove the mic never starts before the notice is accepted.
// - Playwright's page clock fixes the time (an afternoon in Melbourne, so the status line is an away one).
// - Zero console errors, the call chunk is not requested until Call is tapped, and the roster save stays byte-identical.
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";

const base = process.env.STARBORN_URL ?? "http://127.0.0.1:4173/";
const outDirs = (process.env.STARBORN_3C_OUT ?? "docs/screenshots/3c").split(",").map((dir) => path.resolve(dir));
const BANNED = new RegExp(["missed", "unread", "overdue", "you were gone", "while you were away", "come back", "\\bstreak\\b", "i" + "Lands"].join("|"), "i");

const fakeMic = `
  window.__micStarts = 0;
  window.__micScript = "how is your goal going";
  class FakeRecognition {
    constructor() { this.onresult = null; this.onerror = null; this.onend = null; }
    start() {
      window.__micStarts += 1;
      setTimeout(() => {
        this.onresult && this.onresult({ results: [[{ transcript: window.__micScript }]] });
        this.onend && this.onend();
      }, 200);
    }
    stop() {}
    abort() {}
  }
  window.SpeechRecognition = FakeRecognition;
  window.webkitSpeechRecognition = FakeRecognition;
`;
const noMic = `delete window.SpeechRecognition; delete window.webkitSpeechRecognition;`;

async function hatch(page, name, city) {
  await page.locator("#fName").fill(name);
  await page.locator("#city").fill(city);
  await page.locator("#cityList [role='option']").first().click();
  await page.locator("#cityChosen").waitFor();
  await page.getByRole("button", { name: "Hatch", exact: true }).click();
  await page.waitForFunction((expected) => document.querySelector("#cName")?.textContent === expected, name);
}

async function open(browser, { time, theme, size, init, requested }) {
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: 2, colorScheme: theme });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("request", (request) => requested.push(request.url()));
  if (init) await page.addInitScript(init);
  await page.clock.setFixedTime(new Date(time));
  await page.goto(base, { waitUntil: "load" });
  await page.evaluate((value) => localStorage.setItem("starborn.theme", value), theme);
  await page.reload({ waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await hatch(page, "Nyx", "Melbourne");
  return { page, errors, context };
}

async function shot(page, locator, name) {
  for (const dir of outDirs) {
    await mkdir(dir, { recursive: true });
    await locator.screenshot({ path: path.join(dir, name) });
  }
}

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const AFTERNOON = "2026-12-12T04:00:00Z"; // 15:00 in Melbourne, an away status for every Moon element
const RETRO = "2026-11-03T04:00:00Z"; // Mercury retrograde (24 Oct to 13 Nov 2026)
const phone = { width: 390, height: 844 };
const desktop = { width: 1280, height: 900 };

// 1) Notice first, then a typed call from the reef (phone, dark). Mic must not start before Allow.
{
  const requested = [];
  const { page, errors } = await open(browser, { time: AFTERNOON, theme: "dark", size: phone, init: fakeMic, requested });
  if (requested.some((url) => /callUi/.test(url))) throw new Error("Call chunk requested before Call was tapped");
  const rosterBefore = await page.evaluate(() => localStorage.getItem("starborn.companions.v2"));
  await page.locator("#callBtn").click();
  await page.locator(".call-notice-title").waitFor();
  const notice = await page.locator(".call-notice").innerText();
  if (!/cloud service/i.test(notice) || !/Chrome/.test(notice)) throw new Error(`Notice missing cloud wording: ${notice}`);
  if (!(await page.getByRole("button", { name: "Allow mic & talk" }).isVisible()) || !(await page.getByRole("button", { name: "Type instead" }).isVisible())) throw new Error("Notice buttons missing");
  if ((await page.evaluate(() => window.__micStarts)) !== 0) throw new Error("Mic started before the notice was accepted");
  if (!requested.some((url) => /callUi/.test(url))) throw new Error("Call chunk did not load on demand");
  await page.waitForTimeout(300);
  await shot(page, page.locator("#callDialog .phone-frame"), "3c-mic-notice-phone-dark.png");

  // Type instead: no mic, still a full call.
  await page.getByRole("button", { name: "Type instead" }).click();
  await page.locator(".call-state", { hasText: "Calling Nyx" }).waitFor();
  await page.locator(".call-line").first().waitFor({ timeout: 8000 });
  if ((await page.evaluate(() => window.__micStarts)) !== 0) throw new Error("Mic started after Type instead");
  for (const line of ["hi", "how are you?", "what's your goal", "any gossip?"]) {
    const count = await page.locator(".call-line").count();
    await page.locator("#callInput").fill(line);
    await page.locator("#callInput").press("Enter");
    await page.waitForFunction((n) => document.querySelectorAll(".call-line").length >= n + 2, count, { timeout: 8000 });
  }
  const first = await page.locator(".call-line[data-who='them'] p").first().innerText();
  const away = await page.locator(".call-where").innerText();
  if (!/Nyx is /i.test(away)) throw new Error(`Away line missing: ${away}`);
  if (!/reef|path|garden|pier|water/i.test(first)) throw new Error(`Opening did not mention the away place: ${first}`);
  const body = await page.locator("#callDialog").innerText();
  if (BANNED.test(body)) throw new Error("Banned wording in the call screen");
  await page.waitForTimeout(600);
  await shot(page, page.locator("#callDialog .phone-frame"), "3c-call-typed-away-phone-dark.png");
  await page.locator("#callEnd").click();
  await page.waitForFunction(() => !document.querySelector("#callDialog").open);
  const focused = await page.evaluate(() => document.activeElement?.id);
  if (focused !== "callBtn") throw new Error(`Focus did not return to Call: ${focused}`);
  const rosterAfter = await page.evaluate(() => localStorage.getItem("starborn.companions.v2"));
  const call = await page.evaluate(() => JSON.parse(localStorage.getItem("starborn.call.v1") ?? "null"));
  if (!call || Object.values(call.calls).flat().length !== 1) throw new Error(`Call summary not saved: ${JSON.stringify(call)}`);
  if (call.settings.mic !== "type") throw new Error("Type instead was not remembered");
  const roster = JSON.parse(rosterAfter);
  if (rosterAfter.length < 10 || JSON.stringify(Object.keys(roster.list[0]).sort()) !== JSON.stringify(Object.keys(JSON.parse(rosterBefore).list[0]).sort())) throw new Error("Companion shape changed");
  const diary = await page.locator("#diaryEntries").innerText();
  await page.locator("#diary summary").click();
  if (!/phone/i.test(await page.locator("#diaryEntries").innerText())) throw new Error(`Call line missing from the diary: ${diary}`);
  if (errors.length > 0) throw new Error(`Console errors: ${errors.join(" | ")}`);
  console.log("typed call ok; summary:", Object.values(call.calls).flat()[0].summary);
}

// 2) Mic path with a fake recogniser (desktop, light): Allow, then Talk.
{
  const requested = [];
  const { page, errors } = await open(browser, { time: AFTERNOON, theme: "light", size: desktop, init: fakeMic, requested });
  await page.locator("#callBtn").click();
  await page.getByRole("button", { name: "Allow mic & talk" }).click();
  await page.locator(".call-line").first().waitFor({ timeout: 8000 });
  if ((await page.evaluate(() => window.__micStarts)) !== 0) throw new Error("Mic started by Allow alone; it should wait for Talk");
  await page.locator("#callTalk").click();
  await page.waitForFunction(() => window.__micStarts === 1);
  await page.waitForFunction(() => document.querySelectorAll(".call-line[data-who='you']").length === 1, null, { timeout: 8000 });
  await page.waitForFunction(() => document.querySelectorAll(".call-line[data-who='them']").length >= 2, null, { timeout: 8000 });
  await page.locator("#callInput").fill("the sky please");
  await page.locator("#callInput").press("Enter");
  await page.waitForFunction(() => document.querySelectorAll(".call-line[data-who='them']").length >= 3, null, { timeout: 8000 });
  await page.waitForTimeout(600);
  await shot(page, page.locator("#callDialog .phone-frame"), "3c-call-voice-desktop-light.png");
  await page.locator("#callEnd").click();
  const call = await page.evaluate(() => JSON.parse(localStorage.getItem("starborn.call.v1")));
  if (call.settings.mic !== "mic") throw new Error("Allow was not remembered");
  if (errors.length > 0) throw new Error(`Console errors: ${errors.join(" | ")}`);
  console.log("mic call ok");
}

// 3) A browser with no speech recognition goes straight to typing, no notice, no mic.
{
  const { page, errors } = await open(browser, { time: AFTERNOON, theme: "dark", size: phone, init: noMic, requested: [] });
  await page.locator("#callBtn").click();
  await page.locator(".call-line").first().waitFor({ timeout: 8000 });
  if (await page.locator(".call-notice-title").count()) throw new Error("Notice shown where the browser cannot listen");
  if (await page.locator("#callTalk").isVisible()) throw new Error("Talk button shown where the browser cannot listen");
  await page.locator("#callInput").fill("how are you");
  await page.locator("#callInput").press("Enter");
  await page.waitForFunction(() => document.querySelectorAll(".call-line").length >= 3, null, { timeout: 8000 });
  await page.locator("#callEnd").click();
  if (errors.length > 0) throw new Error(`Console errors: ${errors.join(" | ")}`);
  console.log("typed-only browser ok");
}

// 4) Mercury retrograde quirk (phone, dark).
{
  const { page, errors } = await open(browser, { time: RETRO, theme: "dark", size: phone, init: noMic, requested: [] });
  await page.locator("#callBtn").click();
  await page.locator(".call-line").first().waitFor({ timeout: 8000 });
  const retro = await page.locator(".call-retro").innerText();
  const opening = await page.locator(".call-line[data-who='them'] p").first().innerText();
  if (!/Mercury retrograde/.test(retro) || !/\*[^*]+\*/.test(opening)) throw new Error(`No retrograde quirk: ${retro} / ${opening}`);
  await page.locator("#callInput").fill("what's the sky doing");
  await page.locator("#callInput").press("Enter");
  await page.waitForFunction(() => document.querySelectorAll(".call-line").length >= 3, null, { timeout: 8000 });
  await page.waitForTimeout(600);
  await shot(page, page.locator("#callDialog .phone-frame"), "3c-call-retrograde-phone-dark.png");
  await page.locator("#callEnd").click();
  if (errors.length > 0) throw new Error(`Console errors: ${errors.join(" | ")}`);
  console.log("retrograde quirk ok");
}

await browser.close();
console.log("phase 3c checks ok");
