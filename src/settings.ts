import { takeSnapshot } from "./backup/backup";
import { SHARE_KEY } from "./share/shareStore";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { version } from "../package.json";
import "./settings.css";

const nativeExport = registerPlugin<{save(options:{json:string}):Promise<void>}>("SaveExport");

export function exportSave(store: Storage): string {
  const snapshot = takeSnapshot(store, new Date());
  // Sharing credentials grant control of public cards and circles.
  delete snapshot.items[SHARE_KEY];
  return JSON.stringify(snapshot, null, 2);
}

export function clearSave(store: Storage): void {
  for (let i = store.length - 1; i >= 0; i--) {
    const key = store.key(i);
    if (key?.startsWith("starborn.")) store.removeItem(key);
  }
}

export function installSettings() {
  const dialog = document.createElement("dialog");
  dialog.className = "legal";
  dialog.setAttribute("aria-labelledby", "legal-title");
  dialog.innerHTML = `
    <header><h2 id="legal-title">Legal &amp; Data</h2><button class="button" aria-label="Close Settings">×</button></header>
    <p class="hint">Starborn Companion · v${version} · ${__APP_COMMIT__}</p>
    <h3>Privacy Policy</h3>
    <p>Your birth details, chart, wardrobe and progress stay on this device by default. No sign-in is needed. Your save stays here until you clear it or remove the app’s data.</p>
    <p>Word-code backups send an encrypted copy. Friends and Gallery share selected details. Reports and online voice features can also send data off your device.</p>
    <a href="./privacy.html">Full privacy policy and retention periods ↗</a>
    <h3>Your save</h3>
    <p>Keep your JSON export private. It includes birth details and local history. Backup codes and sharing credentials are excluded.</p>
    <button class="button" id="exportSave">Export My Save Data</button>
    <textarea readonly hidden aria-label="Save JSON to copy"></textarea>
    <p>To delete online cards, use Friends before clearing. For backup or other deletion requests, contact <a href="mailto:starborncompanion@gmail.com">starborncompanion@gmail.com</a>.</p>
    <button class="button" id="clearSave">Clear My Save Data</button>
    <div hidden id="confirmClear">
      <p>Erase all Starlings, progress, settings and recovery keys here? This cannot be undone. Online copies and exported files will remain. Keep your recovery codes first.</p>
      <button class="button" id="keepSave">Cancel</button>
      <button class="button" id="eraseSave">Erase on this device</button>
    </div>
    <p role="status"></p>`;
  document.body.append(dialog);
  const get = (id: string) => dialog.querySelector<HTMLButtonElement>("#" + id)!;
  const status = dialog.querySelector("p[role=status]")!;
  const copy = dialog.querySelector("textarea")!;
  const confirm = dialog.querySelector<HTMLElement>("#confirmClear")!;
  dialog.querySelector("header button")!.addEventListener("click", () => dialog.close());
  document.querySelector("#settingsBtn")!.addEventListener("click", () => {
    status.textContent = "";
    confirm.hidden = true;
    get("clearSave").hidden = false;
    dialog.showModal();
    dialog.scrollTop = 0;
  });
  dialog.onclose = () => { copy.hidden = true; copy.value = ""; };
  get("exportSave").onclick = async () => {
    try {
      const data = exportSave(localStorage);
      const file = new File([data], "starborn-save.json", {type:"application/json"});
      if (Capacitor.isPluginAvailable("SaveExport")) {
        await nativeExport.save({json:data});
        status.textContent = "Save exported.";
      } else if (navigator.canShare?.({files:[file]})) {
        await navigator.share({files:[file]});
      } else if (Capacitor.isNativePlatform()) {
        copy.hidden = false;
        copy.value = data;
        copy.select();
        status.textContent = "Copy this text to a private file.";
      } else {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(file);
        link.download = file.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      }
    } catch (error) {
      status.textContent = (error instanceof DOMException && error.name === "AbortError") || (error as {code?:string})?.code === "CANCELLED" ? "Export cancelled." : "Couldn’t export. Check device storage.";
    }
  };
  get("clearSave").onclick = () => {
    get("clearSave").hidden = true;
    confirm.hidden = false;
    get("keepSave").focus();
  };
  get("keepSave").onclick = () => {
    confirm.hidden = true;
    get("clearSave").hidden = false;
    get("clearSave").focus();
  };
  get("eraseSave").onclick = () => {
    try {
      clearSave(localStorage);
      location.reload();
    } catch {
      status.textContent = "Couldn’t finish clearing this save. Check storage permissions.";
    }
  };
}
