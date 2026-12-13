import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const BANNED = /miss you|missed you|\bsad\b|come back|don't leave|do not leave|\bstreak\b|\bdecay\b|abandoned|\blonely\b|\bugly\b|\bfat\b|\bskinny\b|\bstupid\b|\bhate\b|\bworthless\b|\bpathetic\b|you were gone|while you were away/i;
const PHONE_BANNED = /\bmissed\b|\bmiss\b|\bunread\b|\boverdue\b|waiting for you|\bwaiting\b|you haven't|you have not|\bbehind\b|catch up|\bignored\b|neglect/i;

const read = (file: string) => readFileSync(path.resolve(file), "utf8");

describe("Coming Soon / In Development and the Starlings name", () => {
  const html = read("index.html");
  const css = read("src/style.css");
  const start = html.indexOf('<section id="comingSoon"');
  const section = start >= 0 ? html.slice(start, html.indexOf("</section>", start)) : "";

  it("sits inside main, after the hatchery and the companion cards, and before the footer", () => {
    expect(start).toBeGreaterThan(html.indexOf('<section id="companion"'));
    expect(start).toBeLessThan(html.indexOf("</main>"));
    expect(html.indexOf("</main>")).toBeLessThan(html.indexOf('<footer class="site-footer">'));
    expect(section).toContain('aria-labelledby="comingSoonTitle"');
    expect(section).toContain("Coming Soon / In Development");
  });

  it("lists all six approved features in order, with their details", () => {
    const items: [string, string[]][] = [
      ["Mini-games with your Starling", ["stargazing", "constellation puzzles", "tarot pulls", "tea-making"]],
      ["Exploring planets", ["Venus gardens", "Mercury markets", "rings of Saturn", "souvenirs"]],
      ["Room decorating &amp; cozy shop", ["furniture, plants, rugs, and wall art"]],
      ["Wardrobe &amp; earnable outfits", ["robes, accessories, hairstyles, and Rising charms", "daily check-ins"]],
      ["Visiting friends' rooms", ["friends' painted rooms", "little gifts", "how your charts click"]],
      ["Daily transit quests &amp; keepsakes", ["full moons, eclipses, and retrogrades", "limited-time room items"]],
    ];
    expect(section.match(/<li class="coming-soon-card">/g)).toHaveLength(6);
    let last = -1;
    for (const [title, details] of items) {
      const at = section.indexOf(`<h3>${title}</h3>`);
      expect(at, title).toBeGreaterThan(last);
      last = at;
      for (const detail of details) expect(section, detail).toContain(detail);
    }
  });

  it("uses the Starlings name on the hatchery, the roster and the Coming Soon heading", () => {
    expect(html).toContain('<h1 id="hatchTitle">Hatch a Starborn Starling</h1>');
    expect(html).toContain('aria-label="Saved Starlings"');
    expect(section).toContain("What your Starling may do next");
    expect(html).toContain("<title>Starborn Companion</title>");
  });

  it("keeps emoji and pressure wording out of the section", () => {
    expect(section).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(section).not.toMatch(BANNED);
    expect(section).not.toMatch(PHONE_BANNED);
    expect(section).not.toMatch(/star-born/i);
  });

  it("styles the cards from the theme variables, 3 columns on desktop and 1 on phones", () => {
    const block = css.slice(css.indexOf(".coming-soon {"));
    for (const token of ["var(--panel)", "var(--panel-soft)", "var(--line)", "var(--ink)", "var(--dim)", "var(--gold)"]) {
      expect(block, token).toContain(token);
    }
    expect(block).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(block).toMatch(/\.coming-soon-grid \{[^}]*grid-template-columns: minmax\(0, 1fr\);/);
    expect(block).toMatch(/min-width: 960px\) \{\s*\.coming-soon-grid \{ grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/);
  });
});
