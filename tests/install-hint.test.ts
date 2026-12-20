/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { INSTALL_HINT_COPY, INSTALL_HINT_KEY, installInstallHint } from "../src/installHint";

const ANDROID_SAMSUNG = "Mozilla/5.0 (Linux; Android 15; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0 Mobile Safari/537.36";
const WINDOWS_CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const IPHONE_SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1";

function scope(userAgent: string, opts: { standalone?: boolean; native?: boolean } = {}) {
  const target = new EventTarget();
  const fake = {
    navigator: { userAgent, vendor: userAgent.includes("iPhone") ? "Apple Computer, Inc." : "Google Inc.", maxTouchPoints: userAgent.includes("iPhone") ? 5 : 0 },
    matchMedia: () => ({ matches: opts.standalone === true }),
    localStorage: window.localStorage,
    Capacitor: opts.native ? { isNativePlatform: () => true } : undefined,
    addEventListener: target.addEventListener.bind(target),
    dispatchEvent: target.dispatchEvent.bind(target),
  };
  return fake as unknown as typeof globalThis & { dispatchEvent: (e: Event) => boolean };
}

function installEvent(outcome: "accepted" | "dismissed" = "accepted") {
  const event = new Event("beforeinstallprompt", { cancelable: true }) as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
  event.prompt = vi.fn(() => Promise.resolve());
  event.userChoice = Promise.resolve({ outcome });
  return event;
}

afterEach(() => {
  document.body.innerHTML = "";
  window.localStorage.clear();
});

describe("Install card (Android and computers)", () => {
  it("shows under the header once the browser offers install, and Install opens the browser prompt", async () => {
    document.body.innerHTML = `<header class="site-header"></header><main></main>`;
    const s = scope(ANDROID_SAMSUNG);
    installInstallHint(s, document);
    expect(document.querySelector("#installHint")).toBeNull();
    const event = installEvent("accepted");
    s.dispatchEvent(event);
    const card = document.querySelector("#installHint")!;
    expect(card.previousElementSibling?.className).toBe("site-header");
    expect(card.textContent).toContain(INSTALL_HINT_COPY.title);
    expect(event.defaultPrevented).toBe(true);
    (card.querySelector("button") as HTMLButtonElement).click();
    expect(event.prompt).toHaveBeenCalledOnce();
    expect(document.querySelector("#installHint")).toBeNull();
    await new Promise((r) => setTimeout(r, 0));
    expect(window.localStorage.getItem(INSTALL_HINT_KEY)).toBe("dismissed");
  });

  it("remembers Not now", () => {
    const s = scope(WINDOWS_CHROME);
    installInstallHint(s, document);
    s.dispatchEvent(installEvent());
    (document.querySelector(".install-hint-later") as HTMLButtonElement).click();
    expect(document.querySelector("#installHint")).toBeNull();
    expect(window.localStorage.getItem(INSTALL_HINT_KEY)).toBe("dismissed");
    const again = scope(WINDOWS_CHROME);
    installInstallHint(again, document);
    again.dispatchEvent(installEvent());
    expect(document.querySelector("#installHint")).toBeNull();
  });

  it("never shows on iPhone, when already installed, or inside the app", () => {
    for (const s of [scope(IPHONE_SAFARI), scope(ANDROID_SAMSUNG, { standalone: true }), scope(ANDROID_SAMSUNG, { native: true })]) {
      installInstallHint(s, document);
      s.dispatchEvent(installEvent());
    }
    expect(document.querySelector("#installHint")).toBeNull();
  });
});
