import { isNativeApp } from "./apiBase";

const TEXT_INPUT = new Set(["text", "search", "email", "tel", "url", "password", "number", "date", "time", "datetime-local"]);

function isTextField(node: Element | null): node is HTMLInputElement | HTMLTextAreaElement {
  if (node instanceof HTMLTextAreaElement) return true;
  if (!(node instanceof HTMLInputElement)) return false;
  return TEXT_INPUT.has(node.type);
}

function dialogIsOpen(node: HTMLDialogElement): boolean {
  return node.open || node.hasAttribute("open");
}

/**
 * Android back, in order: close the keyboard, step back inside their phone, close the top
 * dialog (cancel, never confirm), then let the caller leave the page or the app.
 * Returns true when the press was used.
 */
export function consumeAndroidBack(doc: Document = document): boolean {
  const active = doc.activeElement;
  if (isTextField(active)) {
    active.blur();
    return true;
  }
  const open = [...doc.querySelectorAll("dialog")].filter((node): node is HTMLDialogElement => node instanceof HTMLDialogElement && dialogIsOpen(node));
  const top = open.at(-1);
  if (!top) {
    const wardrobe = doc.querySelector<HTMLDetailsElement>(".shade-picker[open]");
    if (!wardrobe) return false;
    wardrobe.open = false;
    return true;
  }
  if (top.id === "phoneDialog") {
    const back = doc.querySelector<HTMLButtonElement>("#phoneBack");
    if (back && !back.hidden) {
      back.click();
      return true;
    }
  }
  const close = top.querySelector<HTMLButtonElement>("#phoneClose, #callClose, #friendsClose, #letGoCancel, .alm-close, [aria-label='Close the bug report form']");
  if (close) close.click();
  else top.close();
  return true;
}

/** No-op on the website. In the app, wires the Android back button. */
export function installNativeShell(): void {
  if (!isNativeApp()) return;
  void import("@capacitor/app").then(({ App }) => {
    void App.addListener("backButton", (event) => {
      if (consumeAndroidBack()) return;
      if (event.canGoBack) {
        window.history.back();
        return;
      }
      void App.exitApp();
    });
  });
}
