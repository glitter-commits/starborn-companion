import "./sanctuary.css";
declare const __SANCTUARY_MODELS__: Record<string, string>;

export const SANCTUARIES = [
  { id: "gothic", name: "Gothic astro library", file: "gothic_library.glb", art: "art/rooms/scorpio/room-back.webp", note: "Pause among the shadows. What would you like to understand about yourself tonight?" },
  { id: "reading", name: "Astrology reading library", file: "library.glb", art: "art/rooms/virgo/room-back.webp", note: "Reflect on your natal chart, one placement at a time." },
  { id: "greenhouse", name: "Greenhouse conservatory", file: "greenhouse_park.glb", art: "art/rooms/taurus/room-back.webp", note: "A quiet moment to breathe and notice what is growing in your life." },
] as const;

export function openSanctuaries(): void {
  if (document.querySelector(".sanctuary-dialog")) return;
  const dialog = document.createElement("dialog");
  dialog.className = "sanctuary-dialog";
  dialog.setAttribute("aria-label", "Sanctuaries");
  const header = document.createElement("header");
  const title = document.createElement("h2");
  title.textContent = "Sanctuaries";
  const close = document.createElement("button");
  close.type = "button"; close.textContent = "Close"; close.addEventListener("click", () => dialog.close());
  header.append(title, close);
  const nav = document.createElement("nav");
  nav.setAttribute("aria-label", "Choose a sanctuary");
  const area = document.createElement("section");
  const cards = document.createElement("div");
  cards.className = "sanctuary-cards";
  const buttons: HTMLButtonElement[] = [];
  let dispose = () => {};
  let generation = 0;
  function enter(room: typeof SANCTUARIES[number]) {
    const token = ++generation;
    dispose(); dispose = () => {};
    cards.hidden = true;
    buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.room === room.id)));
    const heading = document.createElement("h3"); heading.textContent = room.name;
    const image = document.createElement("img"); image.src = new URL(room.art, document.baseURI).href; image.alt = "Existing Starborn painted room";
    const stage = document.createElement("div"); stage.className = "sanctuary-stage"; stage.append(image);
    const status = document.createElement("p"); status.className = "sanctuary-status"; status.setAttribute("role", "status");
    const note = document.createElement("p"); note.textContent = room.note;
    area.replaceChildren(heading, stage, status, note);
    const path = __SANCTUARY_MODELS__[room.file];
    status.textContent = path ? "Opening 3D room…" : "Painted sanctuary · 3D model pending";
    if (!path) return;
    const abort = new AbortController();
    dispose = () => abort.abort();
    void import("./sanctuary3d").then(async ({ mountSanctuary3d }) => {
      if (token !== generation) return;
      const release = await mountSanctuary3d(stage, new URL(path, document.baseURI).href, abort.signal, () => {
        image.hidden = false; status.textContent = "Painted sanctuary · 3D unavailable";
      });
      if (token !== generation) { release?.(); return; }
      if (release) {
        image.hidden = true; status.textContent = "Drag to orbit · pinch to zoom · arrows to explore";
        dispose = () => { abort.abort(); release(); };
      } else status.textContent = "Painted sanctuary · 3D unavailable";
    }).catch(() => { if (token === generation) status.textContent = "Painted sanctuary · 3D unavailable"; });
  }
  for (const room of SANCTUARIES) {
    const button = document.createElement("button"); button.type = "button"; button.dataset.room = room.id;
    button.textContent = room.name; button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => enter(room)); buttons.push(button); nav.append(button);
  }
  cards.textContent = "Choose a quiet space to visit.";
  dialog.append(header, nav, cards, area);
  dialog.addEventListener("close", () => { generation++; dispose(); dialog.remove(); document.querySelector<HTMLButtonElement>("#sanctuaryBtn")?.focus(); });
  document.body.append(dialog);
  dialog.showModal();
}
