import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(path.resolve(p), "utf8");

/** Width and height from a PNG header (IHDR starts at byte 16). */
function pngSize(p: string): [number, number] {
  const buf = readFileSync(path.resolve(p));
  expect(buf.subarray(1, 4).toString("ascii")).toBe("PNG");
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

describe("home-screen icons", () => {
  for (const name of ["app", "admin"]) {
    it(`${name} icon PNGs exist at 180, 192 and 512`, () => {
      for (const size of [180, 192, 512]) {
        expect(pngSize(`public/icons/${name}-${size}.png`)).toEqual([size, size]);
      }
      expect(existsSync(path.resolve(`public/icons/${name}.svg`))).toBe(true);
    });
  }

  it("each manifest is valid and every icon it lists exists", () => {
    for (const [file, base] of [["public/manifest.webmanifest", "public"], ["public/admin.webmanifest", "public"]] as const) {
      const manifest = JSON.parse(read(file));
      expect(manifest.theme_color).toBe("#080d1f");
      expect(manifest.icons.length).toBeGreaterThan(0);
      for (const icon of manifest.icons) {
        const rel = String(icon.src).replace(/^\.?\//, "");
        expect(existsSync(path.resolve(base, rel)), icon.src).toBe(true);
      }
    }
    expect(JSON.parse(read("public/admin.webmanifest")).scope).toBe("/admin/");
  });

  it("both pages link their own icon and manifest", () => {
    const app = read("index.html");
    expect(app).toContain('rel="apple-touch-icon" href="./icons/app-180.png"');
    expect(app).toContain('rel="manifest" href="./manifest.webmanifest"');
    const admin = read("public/admin/index.html");
    // Outside /admin/ so they load without the Cloudflare Access cookie.
    expect(admin).toContain('rel="apple-touch-icon" href="../icons/admin-180.png"');
    expect(admin).toContain('rel="manifest" href="../admin.webmanifest"');
  });
});

describe("admin totals and colours", () => {
  it("the list and gallery responses both carry whole-table counts", () => {
    const server = read("server/admin.ts");
    expect(server.match(/totals: await totals\(db\)/g)?.length).toBe(2);
    expect(server).toMatch(/SELECT COUNT\(\*\) AS shared/);
  });

  it("the page shows the counts with textContent only", () => {
    const html = read("public/admin/index.html");
    const js = read("public/admin/admin.js");
    expect(html).toContain('id="totals"');
    expect(js).toContain("showTotals(data.totals)");
    expect(js).toContain('"in the gallery"');
    expect(js).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML/);
  });

  it("admin is midnight blue only, with no light override", () => {
    expect(read("public/admin/index.html")).toContain('<meta name="color-scheme" content="dark">');
    const css = read("public/admin/admin.css");
    expect(css).toContain("--bg: #080d1f");
    expect(css).not.toContain("prefers-color-scheme: light");
  });
});
