import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

const register = readFileSync("public/sw-register.js", "utf8");

function run(options: { native: boolean; host: string }) {
  const unregister = vi.fn(() => Promise.resolve(true));
  const sw = {
    register: vi.fn(() => Promise.resolve({})),
    getRegistrations: vi.fn(() => Promise.resolve([{ unregister }])),
  };
  const deleted: string[] = [];
  const caches = {
    keys: () => Promise.resolve(["starborn-shell-v1", "other"]),
    delete: (key: string) => {
      deleted.push(key);
      return Promise.resolve(true);
    },
  };
  const listeners: Record<string, () => void> = {};
  const window = {
    Capacitor: { isNativePlatform: () => options.native },
    caches,
    addEventListener: (name: string, fn: () => void) => (listeners[name] = fn),
  };
  runInNewContext(register, { window, navigator: { serviceWorker: sw }, location: { hostname: options.host }, caches });
  listeners.load?.();
  return { sw, unregister, deleted };
}

describe("service worker in the Capacitor shell", () => {
  it("never registers sw.js inside a native shell, and clears an older worker and its caches", async () => {
    const { sw, unregister, deleted } = run({ native: true, host: "starborn-companion.pages.dev" });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(sw.register).not.toHaveBeenCalled();
    expect(unregister).toHaveBeenCalled();
    expect(deleted).toEqual(["starborn-shell-v1"]);
  });

  it("still registers on the live site in a browser", () => {
    const { sw } = run({ native: false, host: "starborn-companion.pages.dev" });
    expect(sw.register).toHaveBeenCalledWith("./sw.js");
  });

  it("does not register on localhost in a browser", () => {
    const { sw } = run({ native: false, host: "localhost" });
    expect(sw.register).not.toHaveBeenCalled();
  });

  it("makes sw.js remove itself anywhere but the live site", () => {
    const worker = readFileSync("public/sw.js", "utf8");
    expect(worker).toContain("starborn-companion\\.pages\\.dev");
    expect(worker).toContain("self.registration.unregister()");
  });
});
