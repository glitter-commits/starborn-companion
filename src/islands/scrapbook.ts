/** Scout's Postcard Scrapbook box for the "Send it with Scout" shop: the Photo Mode postcards, newest first. */
import { SCRAPBOOK_EVENT, SCRAPBOOK_MAX, filterById, listPostcards, removePostcard } from "./postcards";

export function scrapbookBox(): HTMLElement {
  const box = document.createElement("div");
  box.className = "isl-scrapbook";
  const head = document.createElement("strong");
  const note = document.createElement("span");
  const grid = document.createElement("div");
  grid.className = "isl-scrapbook-grid";
  box.append(head, note, grid);
  let urls: string[] = [], shown = false;
  const free = () => { urls.forEach(u => URL.revokeObjectURL(u)); urls = []; };
  const fill = () => listPostcards().then(cards => {
    // The shop redraws often: once this box has left the page, let go of its pictures and stop listening.
    if (!box.isConnected && shown) { free(); document.removeEventListener(SCRAPBOOK_EVENT, fill); return; }
    shown ||= box.isConnected;
    free();
    head.textContent = "Postcard Scrapbook · " + cards.length + " / " + SCRAPBOOK_MAX;
    note.textContent = cards.length ? "Your snaps from the island walks. I’ll keep the newest " + SCRAPBOOK_MAX + "." : "Tap 📷 Photo on any island walk and I’ll file your postcards here.";
    grid.replaceChildren(...cards.map(card => {
      const fig = document.createElement("figure");
      const img = document.createElement("img");
      const url = URL.createObjectURL(card.blob);
      urls.push(url);
      img.src = url;
      img.alt = card.place + ", " + card.date;
      img.loading = "lazy";
      const cap = document.createElement("figcaption");
      cap.textContent = card.place + " · " + card.date + (card.filter !== "natural" ? " · " + filterById(card.filter).name : "");
      const save = document.createElement("a");
      save.href = url;
      save.download = "starborn-postcard-" + card.date.replaceAll("/", "-") + (card.blob.type === "image/jpeg" ? ".jpg" : ".webp");
      save.textContent = "Save";
      const drop = document.createElement("button");
      drop.type = "button";
      drop.textContent = "Remove";
      drop.onclick = () => void removePostcard(card.id);
      fig.append(img, cap, save, drop);
      return fig;
    }));
  });
  document.addEventListener(SCRAPBOOK_EVENT, fill);
  void fill();
  return box;
}
