/**
 * Sanctuary Spaces entry. Tiny on purpose: no Three.js and no GLB fetch until a room is opened.
 * The Islands panel is the entry switcher.
 */
import "./sanctuary.css";

export type SanctuaryRoomId = "greenhouse" | "gothic" | "reading";

const SWITCHER_ROOMS: readonly { id: SanctuaryRoomId; title: string; blurb: string }[] = [
  { id: "greenhouse", title: "Greenhouse Conservatory", blurb: "Glass, ferns and a dark garden path under the night roof." },
  { id: "gothic", title: "Goth Astro Library", blurb: "Vaulted shelves and a quiet room for star charts." },
  { id: "reading", title: "Astrology Reading Library", blurb: "A lamp-lit room for long notes and slow reading." },
];

let opening = false;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function renderSanctuarySwitcher(host: HTMLElement): void {
  if (host.querySelector("#sanctuarySpaces")) return;
  const box = el("section", "sanctuary-switch");
  box.id = "sanctuarySpaces";
  box.setAttribute("aria-labelledby", "sanctuarySpacesTitle");
  const title = el("h3", undefined, "Sanctuary Spaces");
  title.id = "sanctuarySpacesTitle";
  box.append(title, el("p", "hint", "Night rooms for quiet looking. A library streams in when you step inside."));
  const list = el("div", "sanctuary-rooms");
  for (const room of SWITCHER_ROOMS) {
    const button = el("button", "sanctuary-room");
    button.type = "button";
    button.dataset.room = room.id;
    button.append(document.createTextNode(room.title), el("span", undefined, room.blurb));
    button.addEventListener("click", () => {
      void enterSanctuaryRoom(room.id);
    });
    list.append(button);
  }
  box.append(list);
  host.append(box);
}

export async function enterSanctuaryRoom(id: SanctuaryRoomId): Promise<void> {
  if (opening) return;
  opening = true;
  try {
    const view = await import("./sanctuaryView");
    await view.openSanctuaryRoom(id);
  } catch {
    showPlainFallback(id);
  } finally {
    opening = false;
  }
}

function showPlainFallback(id: SanctuaryRoomId): void {
  const room = SWITCHER_ROOMS.find((entry) => entry.id === id);
  const dialog = el("dialog", "sanctuary-dialog");
  dialog.setAttribute("aria-label", room?.title ?? "Sanctuary");
  const fallback = el("div", "sanctuary-fallback");
  const card = el("div", "sanctuary-fallback-card");
  card.append(el("div", "sanctuary-fallback-art"), el("h2", undefined, room?.title ?? "Sanctuary"), el("p", undefined, "This room is shown as a still picture on this device."));
  const close = el("button", undefined, "Close");
  close.type = "button";
  close.addEventListener("click", () => dialog.close());
  card.append(close);
  fallback.append(card);
  dialog.append(fallback);
  document.body.append(dialog);
  dialog.addEventListener("close", () => dialog.remove());
  dialog.showModal();
}

