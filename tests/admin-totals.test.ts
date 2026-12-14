import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(path.resolve(p), "utf8");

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
