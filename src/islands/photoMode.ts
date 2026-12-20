/**
 * Photo Mode for the 3D walks (20/12/2026): a camera button on the walk HUD hides the clutter, lets the player orbit and
 * zoom round their Starling, pick a storybook filter and vignette, and snap a postcard for Scout's Postcard Scrapbook.
 * The walk (runWalk.ts) owns the camera; this file owns the buttons, the filter preview and saving the postcard.
 */
import { PHOTO_FILTERS, cssFilter, drawPostcard, encodePostcard, filterById, savePostcard, stampDate } from "./postcards";
import { sfxShutter, sfxTap } from "../sfx";

export const PHOTO_ZOOM_MIN = .45, PHOTO_ZOOM_MAX = 1.6;
export const clampZoom = (z: number) => Math.min(PHOTO_ZOOM_MAX, Math.max(PHOTO_ZOOM_MIN, z));

export interface PhotoHost {
  dialog: HTMLDialogElement;
  canvas: HTMLCanvasElement;
  /** "Mount Basquiat · Aries Island". */
  place: string;
  /** Called on entering/leaving so the walk can stop the Starling and free the camera. */
  toggled: (on: boolean) => void;
  /** Ask the walk to hand over the next freshly drawn frame (read in the same frame, so no preserveDrawingBuffer). */
  grab: (use: (frame: HTMLCanvasElement) => void) => void;
}

export function photoMode(host: PhotoHost) {
  const { dialog, canvas } = host;
  const state = { on: false, zoom: 1, filter: PHOTO_FILTERS[0], vignette: true, busy: false };
  const open = document.createElement("button");
  open.className = "walk-photo-btn";
  open.type = "button";
  open.innerHTML = '<span aria-hidden="true">📷</span><span class="walk-lb">Photo</span>';
  open.setAttribute("aria-label", "Photo Mode: snap a postcard");

  const bar = document.createElement("div");
  bar.className = "walk-photo";
  bar.hidden = true;
  bar.innerHTML = '<div class="walk-photo-top"><button type="button" class="walk-photo-done">Done</button><span>Drag to orbit · pinch or slide to zoom</span></div>'
    + '<i class="walk-photo-vignette" aria-hidden="true"></i><i class="walk-photo-flash" aria-hidden="true"></i>'
    + '<p class="walk-photo-saved" role="status" aria-live="polite"></p>'
    + '<div class="walk-photo-tools"><div class="walk-photo-filters" role="group" aria-label="Filter"></div>'
    + '<div class="walk-photo-row"><label class="walk-photo-zoom">Zoom <input type="range" min="' + PHOTO_ZOOM_MIN + '" max="' + PHOTO_ZOOM_MAX + '" step=".01" value="1"></label>'
    + '<button type="button" class="walk-photo-frame" aria-pressed="true">Vignette</button></div>'
    + '<button type="button" class="walk-photo-snap" aria-label="Snap postcard"><i></i></button></div>';
  const q = <E extends Element>(s: string) => bar.querySelector<E>(s)!;
  const done = q<HTMLButtonElement>(".walk-photo-done"), snap = q<HTMLButtonElement>(".walk-photo-snap");
  const slider = q<HTMLInputElement>("input"), frame = q<HTMLButtonElement>(".walk-photo-frame");
  const vignette = q<HTMLElement>(".walk-photo-vignette"), flash = q<HTMLElement>(".walk-photo-flash"), saved = q<HTMLElement>(".walk-photo-saved");
  const chips = q<HTMLElement>(".walk-photo-filters");
  for (const f of PHOTO_FILTERS) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.textContent = f.name;
    chip.dataset.filter = f.id;
    chip.onclick = () => { sfxTap(); pickFilter(f.id); };
    chips.append(chip);
  }
  function pickFilter(id: string) {
    state.filter = filterById(id);
    canvas.style.filter = state.on ? cssFilter(state.filter) : "";
    for (const chip of chips.children) chip.setAttribute("aria-pressed", String((chip as HTMLElement).dataset.filter === state.filter.id));
  }
  function setZoom(z: number) {
    state.zoom = clampZoom(z);
    slider.value = String(state.zoom);
  }
  slider.oninput = () => setZoom(Number(slider.value));
  frame.onclick = () => {
    state.vignette = !state.vignette;
    frame.setAttribute("aria-pressed", String(state.vignette));
    vignette.hidden = !state.vignette;
  };
  function toggle(on: boolean) {
    if (state.on === on) return;
    state.on = on;
    bar.hidden = !on;
    if (on) dialog.dataset.photo = "on";
    else delete dialog.dataset.photo;
    canvas.style.filter = on ? cssFilter(state.filter) : "";
    saved.textContent = "";
    host.toggled(on);
    (on ? snap : open).focus({ preventScroll: true });
  }
  open.onclick = () => { sfxTap(); toggle(true); };
  done.onclick = () => toggle(false);
  snap.onclick = () => {
    if (state.busy) return;
    state.busy = true;
    sfxShutter();
    // A brief warm flash: restart the CSS animation each time.
    flash.classList.remove("on");
    void flash.offsetWidth;
    flash.classList.add("on");
    host.grab(src => {
      const now = new Date();
      const card = drawPostcard(src, src.width, src.height, { filter: state.filter, vignette: state.vignette, place: host.place, date: stampDate(now) });
      encodePostcard(card).then(async blob => {
        if (blob) await savePostcard({ id: now.getTime().toString(36) + Math.random().toString(36).slice(2, 6), place: host.place, date: stampDate(now), filter: state.filter.id, taken: now.getTime(), blob });
        saved.textContent = blob ? "Saved to Scout’s Postcard Scrapbook ✦" : "Couldn’t save that one, try again.";
      }).finally(() => { state.busy = false; });
    });
  };
  pickFilter(state.filter.id);
  dialog.append(bar);
  return { state, open, toggle, setZoom };
}
