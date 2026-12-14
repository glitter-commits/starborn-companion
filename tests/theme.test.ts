import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { THEME_META, applyThemeMeta } from "../src/theme";

const read = (file: string) => readFileSync(path.resolve(file), "utf8");

/** A tiny stand-in for document: two meta tags, found by selector. */
function fakeDoc() {
  const metas: Record<string, string> = { "theme-color": "", "color-scheme": "" };
  return {
    metas,
    doc: {
      querySelector(selector: string) {
        const name = /meta\[name="([^"]+)"\]/.exec(selector)?.[1];
        if (!name || !(name in metas)) return null;
        return { setAttribute: (attr: string, value: string) => { if (attr === "content") metas[name] = value; } } as unknown as Element;
      },
    } as unknown as Pick<Document, "querySelector">,
  };
}

const PAGES = ["index.html", "changelog.html", "public/privacy.html", "public/admin/index.html"];

describe("Velvet Plum & Gold (dark) and Moonlit Pearl (light)", () => {
  const css = read("src/style.css");
  const root = (selector: string) => new RegExp(selector.replace(/[[\]"]/g, "\\$&") + " \\{([^}]*)\\}").exec(css)?.[1] ?? "";
  const dark = root(":root");
  const light = root(':root[data-theme="light"]');

  it("sets the locked dark palette on :root", () => {
    for (const line of ["--bg: #150c1f;", "--panel: #211330;", "--panel-soft: #2c1b40;", "--field: #2c1b40;", "--line: #5b3d75;", "--ink: #f8effa;", "--dim: #baa3c9;", "--gold: #ecc472;", "--pill-bg: #452559;", "--pill-border: #ecc472;"]) {
      expect(dark).toContain(line);
    }
  });

  it("sets the locked light palette on :root[data-theme=light]", () => {
    for (const line of ["--bg: #f3effa;", "--panel: #ffffff;", "--panel-soft: #f8f5fc;", "--field: #f8f5fc;", "--line: #cfc3e6;", "--ink: #1e1836;", "--dim: #655b85;", "--gold: #9a6f1d;", "--pill-bg: #ebe3fa;", "--pill-border: #9a6f1d;"]) {
      expect(light).toContain(line);
    }
  });

  it("pins color-scheme so mobile Force Dark Mode cannot re-invert either theme", () => {
    expect(dark).toContain("color-scheme: only dark;");
    expect(light).toContain("color-scheme: only light;");
    expect(css).toMatch(/\.roster-button\[aria-pressed="true"\][^{]*\{[^}]*background: var\(--pill-bg\);[^}]*border-color: var\(--pill-border\);/);
  });

  it("keeps none of the old cosmic-blue, forest or paper colours in the app styles and pages", () => {
    const old = /#080d1f|#111a36|#0c1430|#3a4d85|#d4b46a|#eef1ea|#fffcf6|#f5efe2|#10231a|#07110c/i;
    for (const file of ["src/style.css", "src/app.ts", "src/changelog.ts", "src/theme.ts", "public/favicon.svg", "public/theme-init.js", "public/admin/admin.css", ...PAGES]) {
      expect(read(file), file).not.toMatch(old);
    }
  });

  it("sets color-scheme and theme-color for both themes when the theme changes", () => {
    expect(THEME_META.dark).toEqual({ themeColor: "#150c1f", colorScheme: "only dark" });
    expect(THEME_META.light).toEqual({ themeColor: "#f3effa", colorScheme: "only light" });
    const { doc, metas } = fakeDoc();
    applyThemeMeta("light", doc);
    expect(metas).toEqual({ "theme-color": "#f3effa", "color-scheme": "only light" });
    applyThemeMeta("dark", doc);
    expect(metas).toEqual({ "theme-color": "#150c1f", "color-scheme": "only dark" });
  });

  it("calls applyThemeMeta from both theme switchers (the app and the changelog page)", () => {
    for (const file of ["src/app.ts", "src/changelog.ts"]) {
      const source = read(file);
      expect(source, file).toContain('import { applyThemeMeta } from "./theme";');
      expect(source, file).toMatch(/function applyTheme\([^)]*\)[^{]*\{[\s\S]*?applyThemeMeta\(theme\);/);
    }
  });

  it("every page declares color-scheme and theme-color in its head, dark by default", () => {
    for (const file of PAGES) {
      const head = /<head>([\s\S]*?)<\/head>/.exec(read(file))?.[1] ?? "";
      expect(head, file).toContain('<meta name="color-scheme" content="only dark">');
      expect(head, file).toContain('<meta name="theme-color" content="#150c1f">');
    }
  });

  it("the early head script sets both metas for the saved theme before first paint", () => {
    const early = [
      /<script>([\s\S]*?)<\/script>/.exec(read("index.html"))?.[1] ?? "",
      /<script>([\s\S]*?)<\/script>/.exec(read("changelog.html"))?.[1] ?? "",
      read("public/theme-init.js"),
    ];
    for (const script of early) {
      expect(script).toContain('light ? "#f3effa" : "#150c1f"');
      expect(script).toContain('light ? "only light" : "only dark"');
      expect(script).toContain('meta[name="color-scheme"]');
      expect(script).toContain('meta[name="theme-color"]');
    }
    expect(read("public/privacy.html")).toContain('<script src="./theme-init.js"></script>');
    expect(read("public/admin/index.html")).toContain('<script src="../theme-init.js"></script>');
  });

  it("the Privacy and admin pages use the same two palettes with only dark / only light", () => {
    for (const text of [read("public/privacy.html"), read("public/admin/admin.css")]) {
      expect(text).toContain("color-scheme: only dark; --bg: #150c1f; --panel: #211330; --panel-soft: #2c1b40; --line: #5b3d75; --ink: #f8effa; --dim: #baa3c9; --gold: #ecc472;");
      expect(text).toContain('color-scheme: only light; --bg: #f3effa; --panel: #ffffff; --panel-soft: #f8f5fc; --line: #cfc3e6; --ink: #1e1836; --dim: #655b85; --gold: #9a6f1d;');
    }
  });

  it("writes the brand as Starborn, never Star-Born, in the pages and the app text", () => {
    for (const file of [...PAGES, "README.md", "DESIGN.md", "CHANGELOG.md", "src/call/callMic.ts"]) {
      expect(read(file), file).not.toMatch(/star-born/i);
    }
  });
});
