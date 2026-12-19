import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const BANNED = /miss you|missed you|\bsad\b|come back|don't leave|do not leave|\bstreak\b|\bdecay\b|abandoned|\blonely\b|\bugly\b|\bfat\b|\bskinny\b|\bstupid\b|\bhate\b|\bworthless\b|\bpathetic\b|you were gone|while you were away/i;
const PHONE_BANNED = /\bmissed\b|\bmiss\b|\bunread\b|\boverdue\b|waiting for you|\bwaiting\b|you haven't|you have not|\bbehind\b|catch up|\bignored\b|neglect/i;

describe("changelog", () => {
  const page = readFileSync(path.resolve("changelog.html"), "utf8");
  const doc = readFileSync(path.resolve("CHANGELOG.md"), "utf8");
  const index = readFileSync(path.resolve("index.html"), "utf8");
  const privacy = readFileSync(path.resolve("public/privacy.html"), "utf8");

  it("is linked from the page footer and the privacy page, not the header", () => {
    expect(index).toContain('href="./changelog.html"');
    expect(index).toContain('href="./privacy.html"');
    // Ruby, 19/12/2026: the changelog moves to Discord, so the app keeps only the footer link at the very bottom.
    const header = index.slice(index.indexOf('<header class="site-header">'), index.indexOf("</header>"));
    expect(header).not.toContain("changelog");
    expect(index.indexOf('href="./changelog.html"')).toBeGreaterThan(index.indexOf('<footer class="site-footer">'));
    expect(privacy).toContain('href="./changelog.html"');
    expect(page).toContain('href="./privacy.html"');
    expect(page).toContain('href="./"');
    expect(page).toContain('aria-current="page"');
  });

  it("lists shipped work newest first, through Phase 5A visits", () => {
    const dates = [...page.matchAll(/datetime="(\d{4}-\d{2}-\d{2})"/g)].map((match) => match[1]);
    expect(dates[0]).toBe("2026-12-18");
    const ordered = [...dates].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
    expect(dates).toEqual(ordered);
    for (const text of [page, doc]) {
      expect(text).toContain("Phase 5A");
      expect(text).toContain("Visits");
      expect(text).toContain("Phase 1");
      expect(text.toLowerCase()).toContain("pull request #31");
      expect(text.toLowerCase()).toContain("pull request #27");
      expect(text.indexOf("Phase 5A")).toBeLessThan(text.indexOf("Phase 1"));
    }
    expect(page).toContain("Not in the app yet");
    expect(page).not.toMatch(/Decor is available|you can now place/i);
  });

  it("keeps personal details and guilt wording out of the record", () => {
    for (const text of [page, doc]) {
      expect(text).not.toMatch(/@/);
      expect(text).not.toMatch(BANNED);
      expect(text).not.toMatch(PHONE_BANNED);
      expect(text).not.toMatch(/\bKimi\b|\bKojima\b|\bClaude\b/);
    }
  });
});
