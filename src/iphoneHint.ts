import { isNativeApp } from "./apiBase";

/**
 * iPhone has no "Install app" prompt: people must tap Share > Add to Home Screen themselves.
 * This shows one small, dismissible card in an iPhone or iPad browser tab, and asks for
 * persistent storage once Starborn runs from the Home Screen (Safari may clear a tab's
 * saved data after a while away; Home Screen apps are much more likely to keep it).
 */
export const IPHONE_HINT_KEY = "starborn.iphoneHint.v1";

export const IPHONE_HINT_COPY = {
  title: "Put Starborn on your Home Screen",
  safari: "Tap the Share button, then Add to Home Screen. Starborn then opens like an app.",
  inApp: "Open this page in Safari first, then tap Share and Add to Home Screen.",
  why: "Safari can clear a website's saved data if you stay away for a while. From the Home Screen your Starlings are much safer, and Save my Starling gives you a spare key.",
  dismiss: "Got it",
} as const;

export type IphoneEnv = {
  userAgent: string;
  maxTouchPoints: number;
  /** Running from the Home Screen (navigator.standalone or display-mode: standalone). */
  standalone: boolean;
  /** Inside the Capacitor app shell. */
  native: boolean;
};

/** iPhone, iPod, or an iPad (iPadOS says "Macintosh" but has a touch screen). */
export function isAppleTouchDevice(env: Pick<IphoneEnv, "userAgent" | "maxTouchPoints">): boolean {
  return /iPhone|iPad|iPod/.test(env.userAgent) || (/Macintosh/.test(env.userAgent) && env.maxTouchPoints > 1);
}

/** Apps whose built-in browser has no Add to Home Screen. */
export function isInAppBrowser(userAgent: string): boolean {
  return /FBAN|FBAV|Instagram|Snapchat|musical_ly|TikTok|Line\/|LinkedInApp|Twitter/i.test(userAgent);
}

/** What the card should say, or null when it should not show. */
export function iphoneHintKind(env: IphoneEnv): "safari" | "inApp" | null {
  if (env.native || env.standalone || !isAppleTouchDevice(env)) return null;
  return isInAppBrowser(env.userAgent) ? "inApp" : "safari";
}

function readEnv(scope: typeof globalThis): IphoneEnv {
  const nav = scope.navigator as Navigator & { standalone?: boolean };
  let displayStandalone = false;
  try {
    displayStandalone = scope.matchMedia?.("(display-mode: standalone)").matches === true;
  } catch {
    displayStandalone = false;
  }
  return {
    userAgent: nav?.userAgent ?? "",
    maxTouchPoints: nav?.maxTouchPoints ?? 0,
    standalone: nav?.standalone === true || displayStandalone,
    native: isNativeApp(scope),
  };
}

function dismissed(store: Storage | undefined): boolean {
  try {
    return store?.getItem(IPHONE_HINT_KEY) === "dismissed";
  } catch {
    return false;
  }
}

function remember(store: Storage | undefined): void {
  try {
    store?.setItem(IPHONE_HINT_KEY, "dismissed");
  } catch {
    // private mode or full storage: the card just shows again next time
  }
}

/** Builds the card. Exported for tests. */
export function buildIphoneHint(doc: Document, kind: "safari" | "inApp", onDismiss: () => void): HTMLElement {
  const card = doc.createElement("aside");
  card.className = "iphone-hint";
  card.id = "iphoneHint";
  card.setAttribute("aria-label", IPHONE_HINT_COPY.title);
  const title = doc.createElement("p");
  title.className = "iphone-hint-title";
  title.textContent = IPHONE_HINT_COPY.title;
  const how = doc.createElement("p");
  how.className = "iphone-hint-how";
  how.textContent = IPHONE_HINT_COPY[kind];
  const why = doc.createElement("p");
  why.className = "iphone-hint-why";
  why.textContent = IPHONE_HINT_COPY.why;
  const button = doc.createElement("button");
  button.type = "button";
  button.className = "button";
  button.textContent = IPHONE_HINT_COPY.dismiss;
  button.addEventListener("click", () => {
    card.remove();
    onDismiss();
  });
  card.append(title, how, why, button);
  return card;
}

/** Opening the site with ?iphone shows the card on any device, so it can be previewed. Nothing is saved. */
export function wantsPreview(scope: typeof globalThis): boolean {
  try {
    return new URLSearchParams(scope.location?.search ?? "").has("iphone");
  } catch {
    return false;
  }
}

/**
 * Website only. In an iPhone/iPad browser tab: shows the Home Screen card under the header until dismissed.
 * From the Home Screen: asks the browser to keep Starborn's saved data (navigator.storage.persist).
 */
export function installIphoneHint(scope: typeof globalThis = globalThis, doc: Document = document): void {
  const env = readEnv(scope);
  if (env.native) return;
  const preview = wantsPreview(scope);
  if (env.standalone && !preview) {
    try {
      void scope.navigator.storage?.persist?.().catch(() => false);
    } catch {
      // older browsers have no StorageManager
    }
    return;
  }
  const kind = preview ? "safari" : iphoneHintKind(env);
  let store: Storage | undefined;
  try {
    store = scope.localStorage;
  } catch {
    store = undefined;
  }
  if (!kind || (!preview && dismissed(store)) || doc.getElementById("iphoneHint")) return;
  const card = buildIphoneHint(doc, kind, () => (preview ? undefined : remember(store)));
  const header = doc.querySelector(".site-header");
  if (header) header.after(card);
  else doc.body.prepend(card);
}
