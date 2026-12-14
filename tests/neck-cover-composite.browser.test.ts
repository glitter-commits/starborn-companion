// @ts-nocheck
/** Neck cover in the real wearable composite (buildWear via wearableSprite), not only the cover layer on its own. */
import { spawn } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium } from "playwright-core";

const PORT = 4396;
const BASE = "http://127.0.0.1:" + PORT + "/";
let dev;
let browser;

beforeAll(async () => {
  dev = spawn("npx", ["vite", "--bypass-lock", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore", detached: true });
  for (let i = 0; i < 80; i++) { try { await fetch(BASE); break; } catch { await new Promise((r) => setTimeout(r, 300)); } }
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
}, 120_000);

afterAll(async () => {
  await browser?.close();
  try { process.kill(-dev.pid); } catch {}
});

async function composites(cases) {
  const page = await browser.newPage();
  await page.goto(BASE, { waitUntil: "load" });
  const res = await page.evaluate(async (cases) => {
    const sa = await (new Function("u", "return import(u)"))("/src/room/spriteArt.ts");
    const wa = await (new Function("u", "return import(u)"))("/src/room/wearable.ts");
    const S = (await (new Function("u", "return import(u)"))("/src/room/pilot.ts")).PILOT_SIGNS;
    const load = (u) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(u); i.src = u; });
    const out = [];
    for (const [pose, body, head] of cases) {
      const c = await sa.wearableSprite(head, pose, body);
      const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      const lay = wa.wearLayout(S[head], pose, S[body]);
      const f = wa.wearFiles(S[head], pose, S[body]);
      const mk = () => { const k = document.createElement("canvas"); k.width = lay.w; k.height = lay.h; return k.getContext("2d", { willReadFrequently: true }); };
      const bx = mk();
      const bi = await load(f.body);
      bx.drawImage(bi, lay.body.x, lay.body.y, lay.body.w, lay.body.h);
      if (f.collar) { const ci = await load(f.collar); bx.drawImage(ci, lay.body.x, lay.body.y, lay.body.w, lay.body.h); }
      const bd = bx.getImageData(0, 0, lay.w, lay.h).data;
      const hx = mk();
      const hi = await load(f.head);
      hx.translate(lay.neck[0], lay.neck[1]); hx.rotate((lay.rot * Math.PI) / 180); hx.scale(lay.headScale, lay.headScale);
      hx.drawImage(hi, -lay.neckAnchor[0], -lay.neckAnchor[1], lay.headSize[0], lay.headSize[1]);
      const hd = hx.getImageData(0, 0, lay.w, lay.h).data;
      const W = lay.w, H = lay.h;
      const cx = Math.round(lay.neck[0]), cy = Math.round(lay.neck[1]);
      let bare = 0;
      const notch = [];
      for (let x = Math.max(0, cx - 14); x < Math.min(W, cx + 14); x++) for (let y = Math.max(0, cy - 10); y < Math.min(H - 1, cy + 30); y++) {
        const i = (y * W + x) * 4;
        if (bd[i + 3] > 60 || hd[i + 3] > 200) continue;
        let up = false, dn = false;
        for (let k = 1; k <= 12 && !up; k++) if (y - k >= 0 && (bd[((y - k) * W + x) * 4 + 3] > 200 || hd[((y - k) * W + x) * 4 + 3] > 200)) up = true;
        for (let k = 1; k <= 12 && !dn; k++) if (y + k < H && bd[((y + k) * W + x) * 4 + 3] > 200) dn = true;
        if (!up || !dn) continue;
        notch.push([x, y]);
        if (d[i + 3] < 200) bare++;
      }
      const lum = (p, i) => 0.2126 * p[i] + 0.7152 * p[i + 1] + 0.0722 * p[i + 2];
      const notchLum = notch.filter(([x, y]) => d[(y * W + x) * 4 + 3] >= 200).map(([x, y]) => lum(d, (y * W + x) * 4));
      const clothLum = [];
      for (const [x, y] of notch) for (const dir of [-1, 1]) for (let k = 1; k < 40; k++) {
        const xx = x + dir * k; if (xx < 0 || xx >= W) break;
        if (bd[(y * W + xx) * 4 + 3] >= 200) { for (let j = 2; j < 6; j++) { const q = x + dir * (k + j); if (q >= 0 && q < W && bd[(y * W + q) * 4 + 3] >= 200) clothLum.push(lum(bd, (y * W + q) * 4)); } break; }
      }
      const med = (v) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
      out.push({ pose, body, head, notch: notch.length, bare, notchLum: med(notchLum), clothLum: med(clothLum) });
    }
    return out;
  }, cases);
  await page.close();
  return res;
}

describe("neck cover in the real composite", () => {
  it("fills the notch of Virgo late with the Taurus head, darker than the mint cloth beside it", async () => {
    const [r] = await composites([["late", 5, 1]]);
    expect(r.notch).toBeGreaterThan(10);
    expect(r.bare).toBe(0);
    expect(r.notchLum).toBeLessThan(r.clothLum);
    expect(r.notchLum).toBeGreaterThan(r.clothLum * 0.45);
  }, 60_000);

  it("fills the notch of Aquarius standing with the Capricorn head, and keeps bare notch pixels low across the open-collar bodies", async () => {
    const cases = [];
    for (const pose of ["standing", "busy", "late"]) for (const body of [5, 6, 7, 9, 10, 11]) for (let head = 0; head < 12; head++) cases.push([pose, body, head]);
    const res = await composites(cases);
    const aq = res.find((r) => r.pose === "standing" && r.body === 10 && r.head === 9);
    expect(aq.notch).toBeGreaterThan(10);
    expect(aq.bare).toBeLessThan(20);
    const bare = res.reduce((n, r) => n + r.bare, 0);
    console.log("bare notch pixels", bare, res.filter((r) => r.bare > 0).map((r) => r.pose + " b" + r.body + " h" + r.head + " " + r.bare).join(", "));
    expect(bare).toBeLessThan(120);
  }, 180_000);
});
