/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { IPHONE_HINT_COPY, IPHONE_HINT_KEY, installIphoneHint, iphoneHintKind, isAppleTouchDevice } from "../src/iphoneHint";

const withSearch = (s: typeof globalThis, search: string): typeof globalThis => ({ ...s, location: { search } }) as unknown as typeof globalThis;

const IPHONE_SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1";
const IPAD_SAFARI = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15";
const IPHONE_INSTAGRAM = `${IPHONE_SAFARI} Instagram 350.0.0.0`;
const ANDROID_CHROME = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";

type FakeScope = typeof globalThis;

function scope(userAgent: string, opts: { touch?: number; standalone?: boolean; native?: boolean; persist?: () => Promise<boolean>; vendor?: string } = {}): FakeScope {
  const vendor = opts.vendor ?? (/Android/.test(userAgent) ? "Google Inc." : "Apple Computer, Inc.");
  return {
    navigator: { userAgent, vendor, maxTouchPoints: opts.touch ?? 5, standalone: opts.standalone, storage: opts.persist ? { persist: opts.persist } : undefined },
    matchMedia: () => ({ matches: false }),
    localStorage: window.localStorage,
    Capacitor: opts.native ? { isNativePlatform: () => true } : undefined,
  } as unknown as FakeScope;
}

afterEach(() => {
  document.body.innerHTML = "";
  window.localStorage.clear();
});

describe("iPhone Home Screen hint", () => {
  it("knows iPhones and iPads (iPadOS says Macintosh but has touch)", () => {
    const apple = "Apple Computer, Inc.";
    expect(isAppleTouchDevice({ userAgent: IPHONE_SAFARI, maxTouchPoints: 5, vendor: apple })).toBe(true);
    expect(isAppleTouchDevice({ userAgent: IPAD_SAFARI, maxTouchPoints: 5, vendor: apple })).toBe(true);
    expect(isAppleTouchDevice({ userAgent: IPAD_SAFARI, maxTouchPoints: 0, vendor: apple })).toBe(false);
    expect(isAppleTouchDevice({ userAgent: ANDROID_CHROME, maxTouchPoints: 5, vendor: "Google Inc." })).toBe(false);
  });

  it("stays off on Android phones that pretend to be a Mac or an iPhone", () => {
    // Chrome "desktop site" mode and some in-app browsers on Android send a Mac user agent with touch.
    expect(isAppleTouchDevice({ userAgent: IPAD_SAFARI, maxTouchPoints: 5, vendor: "Google Inc." })).toBe(false);
    expect(isAppleTouchDevice({ userAgent: `${IPHONE_SAFARI} Android`, maxTouchPoints: 5, vendor: "Apple Computer, Inc." })).toBe(false);
    installIphoneHint(scope(IPAD_SAFARI, { vendor: "Google Inc." }), document);
    expect(document.querySelector("#iphoneHint")).toBeNull();
  });

  it("shows only in a browser tab, never from the Home Screen or in the app", () => {
    const base = { userAgent: IPHONE_SAFARI, vendor: "Apple Computer, Inc.", maxTouchPoints: 5, standalone: false, native: false };
    expect(iphoneHintKind(base)).toBe("safari");
    expect(iphoneHintKind({ ...base, userAgent: IPHONE_INSTAGRAM })).toBe("inApp");
    expect(iphoneHintKind({ ...base, standalone: true })).toBeNull();
    expect(iphoneHintKind({ ...base, native: true })).toBeNull();
    expect(iphoneHintKind({ ...base, userAgent: ANDROID_CHROME, vendor: "Google Inc." })).toBeNull();
  });

  it("puts the card under the header and remembers Got it", () => {
    document.body.innerHTML = `<header class="site-header"></header><main id="main"></main>`;
    installIphoneHint(scope(IPHONE_SAFARI), document);
    const card = document.querySelector("#iphoneHint")!;
    expect(card).not.toBeNull();
    expect(card.previousElementSibling?.className).toBe("site-header");
    expect(card.textContent).toContain(IPHONE_HINT_COPY.safari);
    card.querySelector("button")!.click();
    expect(document.querySelector("#iphoneHint")).toBeNull();
    expect(window.localStorage.getItem(IPHONE_HINT_KEY)).toBe("dismissed");
    installIphoneHint(scope(IPHONE_SAFARI), document);
    expect(document.querySelector("#iphoneHint")).toBeNull();
  });

  it("tells in-app browsers to open Safari first", () => {
    installIphoneHint(scope(IPHONE_INSTAGRAM), document);
    expect(document.querySelector("#iphoneHint")?.textContent).toContain(IPHONE_HINT_COPY.inApp);
  });

  it("asks to keep saved data when opened from the Home Screen, and shows no card", () => {
    const persist = vi.fn(() => Promise.resolve(true));
    installIphoneHint(scope(IPHONE_SAFARI, { standalone: true, persist }), document);
    expect(persist).toHaveBeenCalledOnce();
    expect(document.querySelector("#iphoneHint")).toBeNull();
  });

  it("does nothing on Android or inside the app", () => {
    installIphoneHint(scope(ANDROID_CHROME), document);
    const persist = vi.fn(() => Promise.resolve(true));
    installIphoneHint(scope(IPHONE_SAFARI, { native: true, persist }), document);
    expect(document.querySelector("#iphoneHint")).toBeNull();
    expect(persist).not.toHaveBeenCalled();
  });

  it("?iphone previews the card on any device, even after Got it, and saves nothing", () => {
    window.localStorage.setItem(IPHONE_HINT_KEY, "dismissed");
    installIphoneHint(withSearch(scope(ANDROID_CHROME), "?iphone"), document);
    const card = document.getElementById("iphoneHint");
    expect(card?.textContent).toContain(IPHONE_HINT_COPY.title);
    window.localStorage.clear();
    (card?.querySelector("button") as HTMLButtonElement).click();
    expect(window.localStorage.getItem(IPHONE_HINT_KEY)).toBeNull();
  });

  it("without ?iphone, Android still shows nothing", () => {
    installIphoneHint(withSearch(scope(ANDROID_CHROME), ""), document);
    expect(document.getElementById("iphoneHint")).toBeNull();
  });

  it("the preview never shows in the Capacitor app", () => {
    installIphoneHint(withSearch(scope(ANDROID_CHROME, { native: true }), "?iphone"), document);
    expect(document.getElementById("iphoneHint")).toBeNull();
  });
});
