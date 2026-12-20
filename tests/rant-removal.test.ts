import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const html = readFileSync(path.resolve("index.html"), "utf8");
const app = readFileSync(path.resolve("src/app.ts"), "utf8");

describe("feedback actions", () => {
  it("removes the Rant at Ruby card and keeps Report a bug in the footer", () => {
    expect(html).not.toContain('id="rantCard"');
    expect(html).not.toContain('id="rantForm"');
    const footerStart = html.indexOf('<footer class="site-footer">');
    const footerEnd = html.indexOf("</footer>", footerStart);
    expect(footerStart).toBeGreaterThanOrEqual(0);
    const footer = html.slice(footerStart, footerEnd);
    expect(footer).toContain('id="bugBtn"');
    expect(footer).toContain(">Report a bug</button>");
  });

  it("does not wire a client-side rant send flow", () => {
    expect(app).not.toMatch(/#rant(Form|Again)/);
    expect(app).not.toContain('import("./rant")');
  });
});
