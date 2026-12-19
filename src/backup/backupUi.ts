/**
 * "Save my Starling" panel. Lazy-loaded from the footer button and the hatchery link.
 * Save shows a four-word code; restore takes the code back. See backup.ts for how the copy is locked.
 */
import { formatDateAU } from "../format";
import { BACKUP_COPY as COPY } from "./backupCopy";
import { applySnapshot, BACKUP_CODE_KEY, countStarlings, fetchBackup, saveBackup, takeSnapshot, type Fetcher, type ListableStore, type Snapshot } from "./backup";
import { makeCode, normaliseCode, unknownWords } from "./words";

export type BackupDeps = {
  trigger?: HTMLElement | null;
  /** Open straight on "Bring my Starlings back" (the hatchery link). */
  focusRestore?: boolean;
  store?: ListableStore;
  fetchImpl?: Fetcher;
  now?: () => Date;
  reload?: () => void;
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(text: string, primary = false): HTMLButtonElement {
  const b = el("button", primary ? "button primary" : "button", text);
  b.type = "button";
  return b;
}

/** The code as a numbered list, so a screen reader says each word on its own and nobody mixes up the order. */
function renderWords(list: HTMLOListElement, code: string): void {
  list.replaceChildren(...code.split(" ").map((word) => el("li", undefined, word)));
}

export function openBackup(deps: BackupDeps = {}): void {
  document.querySelector("#backupDialog")?.remove();
  const store = deps.store ?? window.localStorage;
  const doFetch = deps.fetchImpl ?? ((input: string, init?: RequestInit) => fetch(input, init));
  const now = deps.now ?? (() => new Date());
  const reload = deps.reload ?? (() => window.location.reload());

  const dialog = el("dialog", "bug-dialog backup-dialog");
  dialog.id = "backupDialog";
  dialog.setAttribute("aria-labelledby", "backupTitle");
  const body = el("div", "bug-form backup-body");

  const head = el("div", "bug-head");
  const title = el("h2", "bug-title", COPY.title);
  title.id = "backupTitle";
  const closeX = el("button", "icon-button", "\u2715");
  closeX.type = "button";
  closeX.setAttribute("aria-label", COPY.closeLabel);
  closeX.addEventListener("click", () => dialog.close());
  head.append(title, closeX);

  const explain = el("section", "backup-explain");
  explain.setAttribute("aria-labelledby", "backupExplainTitle");
  const explainTitle = el("h3", "backup-subtitle", COPY.explainTitle);
  explainTitle.id = "backupExplainTitle";
  explain.append(explainTitle, ...COPY.explain.map((line) => el("p", undefined, line)));

  // ---- save ----
  const save = el("section", "backup-section");
  save.setAttribute("aria-labelledby", "backupSaveTitle");
  const saveTitle = el("h3", "backup-subtitle", COPY.saveHeading);
  saveTitle.id = "backupSaveTitle";
  const savedCode = store.getItem(BACKUP_CODE_KEY);
  const saveBtn = button(savedCode ? COPY.updateButton : COPY.saveButton, true);
  const saveStatus = el("p", "backup-status");
  saveStatus.setAttribute("role", "status");
  const codeBox = el("div", "backup-code");
  codeBox.hidden = true;
  const words = el("ol", "backup-words");
  words.id = "backupWords";
  const copyBtn = button(COPY.copyButton);
  const safe = el("p", "hint", COPY.keepItSafe);
  codeBox.append(words, copyBtn, safe);
  save.append(saveTitle, saveBtn, saveStatus, codeBox);

  let busy = false;
  saveBtn.addEventListener("click", async () => {
    if (busy) return;
    const snapshot = takeSnapshot(store, now());
    if (countStarlings(snapshot) === 0) {
      saveStatus.textContent = COPY.nothingToSave;
      return;
    }
    busy = true;
    saveBtn.disabled = true;
    saveBtn.textContent = COPY.saving;
    const code = store.getItem(BACKUP_CODE_KEY) ?? makeCode();
    const again = store.getItem(BACKUP_CODE_KEY) !== null;
    const result = await saveBackup(code, snapshot, doFetch);
    busy = false;
    saveBtn.disabled = false;
    if (result === "saved") {
      store.setItem(BACKUP_CODE_KEY, code);
      saveBtn.textContent = COPY.updateButton;
      saveStatus.textContent = (again ? COPY.savedAgain : COPY.saved) + " " + code + ".";
      renderWords(words, code);
      codeBox.hidden = false;
      copyBtn.dataset.code = code;
    } else {
      saveBtn.textContent = again ? COPY.updateButton : COPY.saveButton;
      saveStatus.textContent = result === "too_big" ? COPY.tooBig : result === "busy" ? COPY.busy : COPY.failed;
    }
  });
  copyBtn.addEventListener("click", () => {
    const code = copyBtn.dataset.code ?? "";
    void navigator.clipboard?.writeText(code).then(() => { saveStatus.textContent = COPY.copied; }, () => undefined);
  });
  if (savedCode) {
    renderWords(words, savedCode);
    copyBtn.dataset.code = savedCode;
    codeBox.hidden = false;
  }

  // ---- restore ----
  const restore = el("section", "backup-section");
  restore.setAttribute("aria-labelledby", "backupRestoreTitle");
  const restoreTitle = el("h3", "backup-subtitle", COPY.restoreHeading);
  restoreTitle.id = "backupRestoreTitle";
  const form = el("form", "backup-restore");
  form.noValidate = true;
  const label = el("label", "field");
  label.htmlFor = "backupInput";
  label.append(el("span", undefined, COPY.restoreLabel));
  const input = el("input");
  input.id = "backupInput";
  input.name = "code";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.setAttribute("autocapitalize", "none");
  input.setAttribute("aria-describedby", "backupInputHint backupError");
  const hint = el("span", "hint", COPY.restoreHint);
  hint.id = "backupInputHint";
  label.append(input, hint);
  const error = el("p", "error");
  error.id = "backupError";
  error.setAttribute("role", "alert");
  const findBtn = el("button", "button", COPY.findButton);
  findBtn.type = "submit";
  const confirmBox = el("div", "backup-confirm");
  confirmBox.hidden = true;
  const foundText = el("p", "backup-status");
  foundText.setAttribute("role", "status");
  const warn = el("p", "hint", COPY.replaceWarning);
  const restoreBtn = button(COPY.restoreButton, true);
  confirmBox.append(foundText, warn, restoreBtn);
  form.append(label, error, findBtn);
  restore.append(restoreTitle, form, confirmBox);

  let found: { code: string; snapshot: Snapshot } | null = null;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy) return;
    confirmBox.hidden = true;
    found = null;
    const code = normaliseCode(input.value);
    if (!code) {
      const unknown = unknownWords(input.value);
      error.textContent = unknown.length > 0 ? COPY.unknownWord(unknown) : COPY.notFourWords;
      input.setAttribute("aria-invalid", "true");
      input.focus();
      return;
    }
    input.removeAttribute("aria-invalid");
    error.textContent = "";
    busy = true;
    findBtn.disabled = true;
    findBtn.textContent = COPY.finding;
    const result = await fetchBackup(code, doFetch);
    busy = false;
    findBtn.disabled = false;
    findBtn.textContent = COPY.findButton;
    if (!result.ok) {
      error.textContent = result.reason === "not_found" ? COPY.notFound : result.reason === "busy" ? COPY.busy : COPY.failed;
      if (result.reason === "not_found") input.setAttribute("aria-invalid", "true");
      return;
    }
    found = { code, snapshot: result.snapshot };
    foundText.textContent = COPY.found(countStarlings(result.snapshot), formatDateAU(result.snapshot.savedAt.slice(0, 10)));
    confirmBox.hidden = false;
    restoreBtn.focus();
  });
  restoreBtn.addEventListener("click", () => {
    if (!found) return;
    applySnapshot(store, found.snapshot);
    store.setItem(BACKUP_CODE_KEY, found.code);
    foundText.textContent = COPY.restored;
    restoreBtn.disabled = true;
    reload();
  });

  const done = button(COPY.close);
  done.addEventListener("click", () => dialog.close());
  const actions = el("div", "form-actions");
  actions.append(done);

  body.append(head, explain, save, restore, actions);
  dialog.append(body);
  dialog.addEventListener("close", () => {
    dialog.remove();
    deps.trigger?.focus();
  });
  document.body.append(dialog);
  dialog.showModal();
  (deps.focusRestore ? input : saveBtn).focus();
}
