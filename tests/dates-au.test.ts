import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { APP_LOCALE, formatBirth, formatDateAU, inputDateAU } from "../src/format";

describe("en-AU dates", () => {
  it("uses Australian English", () => {
    expect(APP_LOCALE).toBe("en-AU");
  });

  it("writes numeric dates as DD/MM/YYYY", () => {
    expect(formatDateAU(2026, 12, 15)).toBe("15/12/2026");
    expect(formatDateAU(2027, 1, 5)).toBe("05/01/2027");
    expect(inputDateAU("2026-12-15")).toBe("15/12/2026");
    expect(inputDateAU("12/15/2026")).toBe("");
    expect(inputDateAU("")).toBe("");
  });

  it("puts the day before the month in written dates", () => {
    expect(formatBirth("2026-12-15T04:00:00Z", "Australia/Sydney")).toMatch(/^15 Dec 2026/);
  });

  it("never formats a shown date in US order", () => {
    const sources = ["src/app.ts", "src/format.ts", "src/phone/phoneUi.ts"].map((file) => readFileSync(file, "utf8")).join("\n");
    expect(sources).not.toMatch(/DateTimeFormat\("en-(US|GB)"/);
    expect(sources).not.toMatch(/toLocale(Date)?String\(\s*(undefined|"en-US")/);
  });

  it("marks the pages and date inputs en-AU and shows a DD/MM/YYYY readout", () => {
    const html = readFileSync("index.html", "utf8");
    expect(html).toContain('<html lang="en-AU">');
    expect(html).toMatch(/id="fDate" type="date" lang="en-AU"/);
    expect(html).toMatch(/id="skyDate" type="date" lang="en-AU"/);
    expect(html).toContain('id="fDateAU"');
    expect(html).toContain('id="skyDateAU"');
  });
});
