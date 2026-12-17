/**
 * The "Rant at Ruby" box on the profile. It posts { message } only to POST /api/v1/rant.
 * No name, no email, no birth details.
 */
import { apiUrl } from "./apiBase";
import { RANT_COPY as COPY, RANT_MESSAGE_MAX } from "./rantCopy";

export type RantDeps = {
  fetchImpl?: (input: string, init?: RequestInit) => Promise<Response>;
};

function field(id: string): HTMLElement {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing #${id}`);
  return node;
}

let fetchImpl: RantDeps["fetchImpl"] = (input, init) => fetch(input, init);
let busy = false;

function showError(text: string): void {
  const status = field("rantStatus");
  const message = field("rantMessage") as HTMLTextAreaElement;
  status.dataset.state = "error";
  status.textContent = text;
  message.setAttribute("aria-invalid", "true");
  message.focus();
}

function clearStatus(): void {
  const status = field("rantStatus");
  field("rantMessage").removeAttribute("aria-invalid");
  status.dataset.state = "";
  status.textContent = "";
}

/** Send the note. The profile page calls this after it has already cancelled the browser submit. */
export function submitRant(): void {
  if (busy) return;
  const form = field("rantForm") as HTMLFormElement;
  const message = field("rantMessage") as HTMLTextAreaElement;
  const send = field("rantSend") as HTMLButtonElement;
  const sent = field("rantSent");
  const thanks = field("rantThanks");
  message.maxLength = RANT_MESSAGE_MAX;
  const text = message.value.trim();
  if (!text) {
    showError(COPY.empty);
    return;
  }
  clearStatus();
  busy = true;
  send.disabled = true;
  form.setAttribute("aria-busy", "true");
  const post = fetchImpl ?? ((input: string, init?: RequestInit) => fetch(input, init));
  void post(apiUrl("/api/v1/rant"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: text }),
  })
    .then(async (response) => {
      if (response.ok) {
        form.hidden = true;
        sent.hidden = false;
        thanks.focus();
        return;
      }
      const body = await response.json().catch(() => null) as { error?: string } | null;
      showError(response.status === 429 || body?.error === "rants_full" ? COPY.busy : COPY.failed);
    })
    .catch(() => showError(COPY.failed))
    .finally(() => {
      busy = false;
      send.disabled = false;
      form.removeAttribute("aria-busy");
    });
}

/** Back to an empty box after a note has been sent. */
export function writeAnother(): void {
  const message = field("rantMessage") as HTMLTextAreaElement;
  message.value = "";
  clearStatus();
  field("rantSent").hidden = true;
  field("rantForm").hidden = false;
  message.focus();
}

/** Tests attach a fake fetch and the same submit the page uses. */
export function wireRant(deps: RantDeps = {}): void {
  fetchImpl = deps.fetchImpl ?? ((input, init) => fetch(input, init));
  busy = false;
  const form = field("rantForm") as HTMLFormElement;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    submitRant();
  });
  field("rantAgain").addEventListener("click", () => writeAnother());
}
