import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("installable website", () => {
  const manifest = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8")) as {
    name: string;
    display: string;
    orientation: string;
    start_url: string;
    icons: { src: string; sizes: string; purpose?: string }[];
  };

  it("is a standalone portrait app named Starborn Companion", () => {
    expect(manifest.name).toBe("Starborn Companion");
    expect(manifest.display).toBe("standalone");
    expect(manifest.orientation).toBe("portrait");
    expect(manifest.start_url).toBe("./");
    const any = manifest.icons.filter((icon) => icon.purpose === "any").map((icon) => icon.sizes);
    const maskable = manifest.icons.filter((icon) => icon.purpose === "maskable").map((icon) => icon.sizes);
    expect(any).toEqual(expect.arrayContaining(["192x192", "512x512"]));
    expect(maskable).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  });

  it("points the hatchery at the manifest and the service worker", () => {
    const index = readFileSync("index.html", "utf8");
    expect(index).toContain('href="./manifest.webmanifest"');
    expect(index).toContain('src="./sw-register.js"');
    expect(index).toContain("viewport-fit=cover");
    const worker = readFileSync("public/sw.js", "utf8");
    expect(worker).toContain("/admin");
    expect(worker).toContain("api/v1/admin");
    expect(worker).toContain('self.addEventListener("fetch"');
  });
});
