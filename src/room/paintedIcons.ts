import { charmIconSvg } from "./fallback2d";
import type { AvatarLook, CharmRef } from "./bigThreeAvatar";
import { charmIconUrl, charmSpriteUrl, CHARM_ICON_PX, CHARM_SPRITE_PX } from "./paintedItems";

/**
 * DOM side of the painted charms. Each slot shows Kojima's painted image, and falls back to the old flat SVG
 * silhouette if that one file cannot load (offline, blocked), so a slot is never empty.
 */
function paintedImage(slot: HTMLElement, src: string, size: number, className: string, lazy: boolean, fallback: () => string): void {
  const current = slot.querySelector<HTMLImageElement>("img");
  if (current && current.dataset.src === src) return;
  const img = document.createElement("img");
  img.className = className;
  img.alt = "";
  img.width = size;
  img.height = size;
  img.decoding = "async";
  img.draggable = false;
  if (lazy) img.loading = "lazy";
  img.dataset.src = src;
  img.addEventListener("error", () => {
    if (img.isConnected) slot.innerHTML = fallback();
  }, { once: true });
  img.src = src;
  slot.replaceChildren(img);
}

/** A 96px picker icon. Lazy, so the closed "All 36 charms" list fetches nothing until it opens. */
export function paintCharmIcon(slot: HTMLElement, ref: CharmRef, look: AvatarLook): void {
  paintedImage(slot, charmIconUrl(ref), CHARM_ICON_PX, "charm-icon charm-icon-painted", true, () => charmIconSvg(ref, look));
}

/** The 256px charm sprite that floats at the companion's raised palm in the painted room. */
export function paintCharmSprite(slot: HTMLElement, ref: CharmRef, look: AvatarLook, onFallback: () => void): void {
  paintedImage(slot, charmSpriteUrl(ref), CHARM_SPRITE_PX, "pr-charm-painted", false, () => {
    onFallback();
    return charmIconSvg(ref, look);
  });
}
