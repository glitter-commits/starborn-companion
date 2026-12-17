/**
 * "Report a bug" form. Lazy-loaded from the footer button. It sends what the player typed plus a short list of
 * basic device facts (never birth data, names, diary text or Starling names) to POST /api/v1/bug-report.
 */
import { apiUrl } from "./apiBase";
import { BUG_COPY as COPY, BUG_MESSAGE_MAX, BUG_STEPS_MAX } from "./bugReportCopy";

export type BugContext = {
  commit: string;
  page: string;
  screen: string;
  userAgent: string;
  viewport: string;
  screenSize: string;
  pixelRatio: number;
  theme: "light" | "dark";
  sentAt: string;
};

export type BugReportDeps = {
  /** The button that opened the form: focus goes back to it. */
  trigger?: HTMLElement | null;
  fetchImpl?: (input: string, init?: RequestInit) => Promise<Response>;
  now?: () => Date;
};

const word = (value: string | undefined): string => (value ?? "").replace(/[^a-z0-9_-]/gi, "").toLowerCase();

/** Which screen the player is on, in plain words: no names, no text from the page. */
export function screenLabel(doc: Document = document): string {
  const parts: string[] = [];
  const hatch = doc.querySelector<HTMLElement>("#hatch");
  parts.push(hatch && !hatch.hidden ? "hatchery" : "companion");
  const view = word(doc.querySelector<HTMLElement>('[data-home-view][aria-pressed="true"]')?.dataset.homeView);
  if (view) parts.push(view);
  const phone = doc.querySelector<HTMLDialogElement>("#phoneDialog");
  if (phone?.open) parts.push(("phone " + word(phone.dataset.screen)).trim());
  if (doc.querySelector<HTMLDialogElement>("#callDialog")?.open) parts.push("call");
  if (doc.querySelector<HTMLDialogElement>("#friendsDialog")?.open) parts.push("friends");
  return parts.join(", ");
}

/** The basic device facts attached to every report. Nothing here comes from a companion or from anything typed. */
export function buildContext(now: Date, win: Window = window, doc: Document = document): BugContext {
  const path = win.location.pathname;
  const ua = (win.navigator.userAgent || "").replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 300);
  return {
    commit: typeof __APP_COMMIT__ === "string" && /^[0-9a-z.-]{1,40}$/i.test(__APP_COMMIT__) ? __APP_COMMIT__ : "unknown",
    page: /^\/[A-Za-z0-9._~\-/]{0,119}$/.test(path) ? path : "/",
    screen: screenLabel(doc),
    userAgent: ua,
    viewport: Math.round(win.innerWidth) + "x" + Math.round(win.innerHeight),
    screenSize: Math.round(win.screen?.width ?? 0) + "x" + Math.round(win.screen?.height ?? 0),
    pixelRatio: Math.round((win.devicePixelRatio || 1) * 100) / 100,
    theme: doc.documentElement.dataset.theme === "light" ? "light" : "dark",
    sentAt: now.toISOString(),
  };
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

type Parts = {
  dialog: HTMLDialogElement;
  form: HTMLFormElement;
  message: HTMLTextAreaElement;
  steps: HTMLTextAreaElement;
  error: HTMLElement;
  send: HTMLButtonElement;
  done: HTMLElement;
  doneClose: HTMLButtonElement;
};

function build(): Parts {
  const dialog = el("dialog", "bug-dialog");
  dialog.id = "bugDialog";
  dialog.setAttribute("aria-labelledby", "bugTitle");

  const form = el("form", "bug-form");
  form.noValidate = true;
  const head = el("div", "bug-head");
  const title = el("h2", "bug-title", COPY.title);
  title.id = "bugTitle";
  const closeX = el("button", "icon-button", "\u2715");
  closeX.type = "button";
  closeX.setAttribute("aria-label", COPY.closeLabel);
  closeX.addEventListener("click", () => dialog.close());
  head.append(title, closeX);

  const intro = el("p", "hint", COPY.intro);

  const messageLabel = el("label", "field");
  messageLabel.htmlFor = "bugMessage";
  messageLabel.append(el("span", undefined, COPY.messageLabel));
  const message = el("textarea");
  message.id = "bugMessage";
  message.name = "message";
  message.rows = 5;
  message.maxLength = BUG_MESSAGE_MAX;
  message.required = true;
  message.setAttribute("aria-describedby", "bugMessageHint bugError");
  const messageHint = el("span", "hint", COPY.limitHint);
  messageHint.id = "bugMessageHint";
  messageLabel.append(message, messageHint);

  const stepsLabel = el("label", "field");
  stepsLabel.htmlFor = "bugSteps";
  const stepsText = el("span", undefined, COPY.stepsLabel + " ");
  stepsText.append(el("span", "hint", "(" + COPY.optional.toLowerCase() + ")"));
  stepsLabel.append(stepsText);
  const steps = el("textarea");
  steps.id = "bugSteps";
  steps.name = "steps";
  steps.rows = 3;
  steps.maxLength = BUG_STEPS_MAX;
  stepsLabel.append(steps);

  const note = el("p", "hint bug-note", COPY.sends + " ");
  const privacy = el("a", undefined, COPY.privacyLink);
  privacy.href = "./privacy.html";
  note.append(privacy);

  const error = el("p", "error");
  error.id = "bugError";
  error.setAttribute("role", "alert");

  const actions = el("div", "form-actions");
  const send = el("button", "button primary", COPY.send);
  send.type = "submit";
  const cancel = el("button", "button", COPY.cancel);
  cancel.type = "button";
  cancel.addEventListener("click", () => dialog.close());
  actions.append(send, cancel);

  form.append(head, intro, messageLabel, stepsLabel, note, error, actions);

  const done = el("div", "bug-done");
  done.hidden = true;
  const thanks = el("p", "bug-thanks", COPY.thanks);
  thanks.setAttribute("role", "status");
  const doneClose = el("button", "button primary", COPY.close);
  doneClose.type = "button";
  doneClose.addEventListener("click", () => dialog.close());
  const doneHead = el("div", "bug-head");
  const doneTitle = el("h2", "bug-title", COPY.title);
  doneHead.append(doneTitle);
  done.append(doneHead, thanks, doneClose);

  dialog.append(form, done);
  document.body.append(dialog);
  return { dialog, form, message, steps, error, send, done, doneClose };
}

let parts: Parts | null = null;
let busy = false;

export function openBugReport(deps: BugReportDeps = {}): void {
  const existing = document.querySelector<HTMLDialogElement>("#bugDialog");
  if (!existing) parts = null;
  const p = (parts ??= build());
  const doFetch = deps.fetchImpl ?? ((input: string, init?: RequestInit) => fetch(input, init));
  const now = deps.now ?? (() => new Date());

  // A fresh open shows the form again (a draft kept from a cancelled try stays in the boxes).
  p.form.hidden = false;
  p.done.hidden = true;
  p.error.textContent = "";
  p.message.removeAttribute("aria-invalid");
  p.send.disabled = false;
  p.send.textContent = COPY.send;
  busy = false;

  p.dialog.onclose = () => deps.trigger?.focus();
  p.form.onsubmit = async (event) => {
    event.preventDefault();
    if (busy) return;
    const message = p.message.value.trim();
    if (!message) {
      p.error.textContent = COPY.empty;
      p.message.setAttribute("aria-invalid", "true");
      p.message.focus();
      return;
    }
    p.message.removeAttribute("aria-invalid");
    p.error.textContent = "";
    busy = true;
    p.send.disabled = true;
    p.send.textContent = COPY.sending;
    const steps = p.steps.value.trim();
    const body = { message, ...(steps ? { steps } : {}), context: buildContext(now()) };
    try {
      const response = await doFetch(apiUrl("/api/v1/bug-report"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        p.error.textContent = response.status === 429 || response.status === 503 ? COPY.busy : COPY.failed;
        return;
      }
      p.message.value = "";
      p.steps.value = "";
      p.form.hidden = true;
      p.done.hidden = false;
      p.doneClose.focus();
    } catch {
      p.error.textContent = COPY.failed;
    } finally {
      busy = false;
      p.send.disabled = false;
      p.send.textContent = COPY.send;
    }
  };

  if (!p.dialog.open) p.dialog.showModal();
  p.message.focus();
}
