/**
 * Preview clock for a dev build opened with ?dev=1.
 * Production builds do not import this module.
 */
const STORAGE_KEY = "starborn.devNow";

export function mountDevClock(): void {
  const panel = document.createElement("section");
  panel.id = "devClock";
  panel.style.margin = "16px auto 32px";
  panel.style.width = "min(1120px, calc(100% - 32px))";
  panel.style.padding = "12px";
  panel.style.border = "1px dashed var(--line)";
  panel.style.borderRadius = "12px";
  const form = document.createElement("form");
  form.style.display = "flex";
  form.style.flexWrap = "wrap";
  form.style.gap = "8px";
  form.style.alignItems = "end";
  const label = document.createElement("label");
  label.className = "field";
  label.textContent = "Preview clock";
  const input = document.createElement("input");
  input.type = "datetime-local";
  input.id = "devWhen";
  const stored = sessionStorage.getItem(STORAGE_KEY);
  if (stored) {
    const date = new Date(stored);
    if (!Number.isNaN(date.getTime())) input.value = toLocalInput(date);
  }
  label.append(input);
  const apply = document.createElement("button");
  apply.type = "submit";
  apply.className = "button";
  apply.textContent = "Use this clock";
  const clear = document.createElement("button");
  clear.type = "button";
  clear.className = "button";
  clear.textContent = "Use the real clock";
  clear.addEventListener("click", () => {
    sessionStorage.removeItem(STORAGE_KEY);
    window.location.reload();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!input.value) return;
    const parsed = new Date(input.value);
    if (Number.isNaN(parsed.getTime())) return;
    sessionStorage.setItem(STORAGE_KEY, parsed.toISOString());
    window.location.reload();
  });
  form.append(label, apply, clear);
  panel.append(form);
  document.body.append(panel);
}

function toLocalInput(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
