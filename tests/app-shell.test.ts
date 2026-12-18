import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { apiUrl, isNativeApp, LIVE_API_ORIGIN } from "../src/apiBase";

describe("installed app API base", () => {
  it("stays relative on the website", () => {
    expect(isNativeApp()).toBe(false);
    expect(apiUrl("/api/v1/cards")).toBe("/api/v1/cards");
    expect(apiUrl("/api/v1/voice")).toBe("/api/v1/voice");
  });

  it("calls the live site from the Capacitor shell", () => {
    const scope = { Capacitor: { isNativePlatform: () => true } } as unknown as typeof globalThis;
    expect(isNativeApp(scope)).toBe(true);
    expect(apiUrl("/api/v1/cards", scope)).toBe(LIVE_API_ORIGIN + "/api/v1/cards");
    expect(apiUrl("/api/v1/rant", scope)).toBe("https://starborn-companion.pages.dev/api/v1/rant");
  });

  it("ignores a Capacitor object that is not the native shell", () => {
    const scope = { Capacitor: { isNativePlatform: () => false } } as unknown as typeof globalThis;
    expect(apiUrl("/api/v1/bug-report", scope)).toBe("/api/v1/bug-report");
  });

  it("matches the Capacitor hostname the server allows", () => {
    const cap = JSON.parse(readFileSync("capacitor.config.json", "utf8")) as { server: { androidScheme: string; hostname: string }; appName: string };
    expect(cap.appName).toBe("Starborn Companion");
    expect(`${cap.server.androidScheme}://${cap.server.hostname}`).toBe("https://localhost");
  });
});
