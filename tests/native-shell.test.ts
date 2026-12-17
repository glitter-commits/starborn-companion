/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from "vitest";
import { consumeAndroidBack } from "../src/nativeShell";

function page(html: string): Document {
  document.body.innerHTML = html;
  return document;
}

describe("Android back", () => {
  it("blurs a text field before it closes anything", () => {
    const doc = page(`<dialog id="phoneDialog" open><input id="name"><button id="phoneClose">Close</button></dialog>`);
    const input = doc.querySelector<HTMLInputElement>("#name")!;
    const close = doc.querySelector<HTMLButtonElement>("#phoneClose")!;
    const closed = vi.fn();
    close.addEventListener("click", closed);
    input.focus();
    expect(consumeAndroidBack(doc)).toBe(true);
    expect(doc.activeElement).not.toBe(input);
    expect(closed).not.toHaveBeenCalled();
  });

  it("steps back inside their phone before closing it", () => {
    const doc = page(`<dialog id="phoneDialog" open><button id="phoneBack">Home</button><button id="phoneClose">Close</button></dialog>`);
    const back = doc.querySelector<HTMLButtonElement>("#phoneBack")!;
    const close = doc.querySelector<HTMLButtonElement>("#phoneClose")!;
    const backed = vi.fn();
    const closed = vi.fn();
    back.addEventListener("click", backed);
    close.addEventListener("click", closed);
    expect(consumeAndroidBack(doc)).toBe(true);
    expect(backed).toHaveBeenCalledOnce();
    expect(closed).not.toHaveBeenCalled();
  });

  it("closes the phone from the home screen", () => {
    const doc = page(`<dialog id="phoneDialog" open><button id="phoneBack" hidden>Home</button><button id="phoneClose">Close</button></dialog>`);
    const close = doc.querySelector<HTMLButtonElement>("#phoneClose")!;
    const closed = vi.fn();
    close.addEventListener("click", closed);
    expect(consumeAndroidBack(doc)).toBe(true);
    expect(closed).toHaveBeenCalledOnce();
  });

  it("closes the top dialog and cancels letting them go", () => {
    const doc = page(`
      <dialog id="phoneDialog" open><button id="phoneClose">Close</button></dialog>
      <dialog id="letGoDialog" open><button id="letGoCancel">Cancel</button><button id="letGoConfirm">Let them go</button></dialog>
    `);
    const cancel = doc.querySelector<HTMLButtonElement>("#letGoCancel")!;
    const confirm = doc.querySelector<HTMLButtonElement>("#letGoConfirm")!;
    const phoneClose = doc.querySelector<HTMLButtonElement>("#phoneClose")!;
    const cancelled = vi.fn();
    const confirmed = vi.fn();
    const phoneClosed = vi.fn();
    cancel.addEventListener("click", cancelled);
    confirm.addEventListener("click", confirmed);
    phoneClose.addEventListener("click", phoneClosed);
    expect(consumeAndroidBack(doc)).toBe(true);
    expect(cancelled).toHaveBeenCalledOnce();
    expect(confirmed).not.toHaveBeenCalled();
    expect(phoneClosed).not.toHaveBeenCalled();
  });

  it("does nothing when no dialog is open, so the app can exit", () => {
    const doc = page(`<button id="phoneClose">Close</button>`);
    expect(consumeAndroidBack(doc)).toBe(false);
  });
});
