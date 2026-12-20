import { isNativeApp } from "./apiBase";
import { isAppleTouchDevice } from "./iphoneHint";

/**
 * Android and computer browsers (Chrome, Edge, Samsung Internet) can install Starborn as an app.
 * They announce it with a "beforeinstallprompt" event; this keeps that event and shows one small,
 * dismissible card whose Install button opens the browser's own install prompt.
 * iPhones get their own card instead (src/iphoneHint.ts). Browsers without the event (Firefox, Safari on a Mac) see nothing.
 */
export const INSTALL_HINT_KEY = "starborn.installHint.v1";

export const INSTALL_HINT_COPY = {
  title: "Install Starborn?",
  how: "It opens like an app, from its own icon.",
  install: "Install",
  dismiss: "Not now",
} as const;

/** The browser's install event (not in TypeScript's DOM types yet). */
export type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function storage(scope: typeof globalThis): Storage | undefined {
  try {
    return scope.localStorage;
  } catch {
    return undefined;
  }
}

function dismissed(store: Storage | undefined): boolean {
  try {
    return store?.getItem(INSTALL_HINT_KEY) === "dismissed";
  } catch {
    return false;
  }
}

function remember(store: Storage | undefined): void {
  try {
    store?.setItem(INSTALL_HINT_KEY, "dismissed");
  } catch {
    // private mode or full storage: the card just shows again next time
  }
}

function standalone(scope: typeof globalThis): boolean {
  try {
    return scope.matchMedia?.("(display-mode: standalone)").matches === true;
  } catch {
    return false;
  }
}

/** Builds the card: one small line like the iPhone card, with Install and Not now. Exported for tests. */
export function buildInstallHint(doc: Document, onInstall: () => void, onDismiss: () => void): HTMLElement {
  const card = doc.createElement("aside");
  card.className = "iphone-hint install-hint";
  card.id = "installHint";
  card.setAttribute("aria-label", INSTALL_HINT_COPY.title);
  const text = doc.createElement("p");
  const title = doc.createElement("strong");
  title.textContent = INSTALL_HINT_COPY.title;
  text.append(title, ` ${INSTALL_HINT_COPY.how}`);
  const install = doc.createElement("button");
  install.type = "button";
  install.className = "iphone-hint-close";
  install.textContent = INSTALL_HINT_COPY.install;
  install.addEventListener("click", onInstall);
  const later = doc.createElement("button");
  later.type = "button";
  later.className = "iphone-hint-close install-hint-later";
  later.textContent = INSTALL_HINT_COPY.dismiss;
  later.addEventListener("click", onDismiss);
  card.append(text, install, later);
  return card;
}

/** Website only: waits for the browser's install event, then shows the card under the header until installed or dismissed. */
export function installInstallHint(scope: typeof globalThis = globalThis, doc: Document = document): void {
  if (isNativeApp(scope) || standalone(scope)) return;
  const nav = scope.navigator;
  if (isAppleTouchDevice({ userAgent: nav?.userAgent ?? "", vendor: nav?.vendor ?? "", maxTouchPoints: nav?.maxTouchPoints ?? 0 })) return;
  const store = storage(scope);
  if (dismissed(store)) return;

  const close = () => {
    doc.getElementById("installHint")?.remove();
    remember(store);
  };

  scope.addEventListener("beforeinstallprompt", (event) => {
    if (dismissed(store) || doc.getElementById("installHint")) return;
    event.preventDefault();
    const prompt = event as InstallPromptEvent;
    const card = buildInstallHint(
      doc,
      () => {
        card.remove();
        void prompt
          .prompt()
          .then(() => prompt.userChoice)
          .then((choice) => {
            if (choice?.outcome === "accepted") remember(store);
          })
          .catch(() => undefined);
      },
      close,
    );
    const header = doc.querySelector(".site-header");
    if (header) header.after(card);
    else doc.body.prepend(card);
  });

  scope.addEventListener("appinstalled", close);
}
