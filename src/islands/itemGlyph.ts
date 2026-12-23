import type { InventoryItem, InventoryKind } from "./inventory";

/** A drawn mark for an Inventory slot. Shown on its own, or behind a painted picture if that picture fails to load. */

const BY_ID: Record<string, string> = {
  "aries-backpack": "M8 7h8a1 1 0 0 1 1 1v11H7V8a1 1 0 0 1 1-1zm2-2h4v2h-4z",
  "aries-chest": "M3 9h18v10H3zM5 9V6h14v3zM11 12h2v4h-2z",
  "taurus-anzac-biscuits": "M8 6a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm5 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8z",
  "taurus-greenhouse-seed-cabinet": "M5 3h14v18H5zM5 9h14V8H5zm4 4h2v5H9z",
  "gemini-ladybug-coin": "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zm-1 2h2v14h-2z",
  "gemini-palm-tree-coin": "M11 11h2v9h-2zM6 11c2-4 4-5 6-3 2-2 4-1 6 3-3 0-4-1-6-1s-3 1-6 1z",
  "cancer-listening-shell": "M12 19c4 0 7-4 7-8 0-1-5 1-7 4-2-3-7-5-7-4 0 4 3 8 7 8z",
  "cancer-cosmic-paintbrush": "M14 3l7 7-8 8H8v-5zM6 18h5l-2 3H5z",
  "leo-rhinestone-sun-crown": "M3 16l4-9 5 6 5-6 4 9zM5 16h14v3H5z",
  "leo-gilded-tarot-deck": "M7 3h8l3 3v15H7zM15 3v3h3z",
  "virgo-pressed-flower-grimoire": "M6 3h9l3 3v15H6zM12 9l2 3-2 4-2-4z",
  "virgo-starverse-encyclopaedia": "M4 4h7v16H4zM13 4h7v16h-7z",
  "libra-pocket-saxophone": "M8 3h3v8l5 3v2a3 3 0 1 1-4-3l-2-1V3z",
  "libra-rose-quartz-music-box": "M5 10h14v9H5zM9 10V7h6v3zM11 4h2v3h-2z",
  "scorpio-black-opal-skeleton-key": "M6 6a4 4 0 1 1 1 7l7-1v3h-2v-2h-2v3h-2l-2-3z",
  "scorpio-velvet-batwing-choker": "M2 12c3-6 6-6 10 0 4-6 7-6 10 0-4 3-6 2-10 0-4 2-6 3-10 0z",
  "sagittarius-neon-mirror": "M7 3h10v13H7zM8 18h8v2H8z",
  "sagittarius-infinite-atlas": "M4 6l8-3 8 3v12l-8 3-8-3z",
  "capricorn-ruby-moth-lantern": "M9 7h6l2 4v7H7v-7zM11 3h2v4h-2z",
  "capricorn-solstice-compass": "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zm0 4l3 6-6 2z",
  "aquarius-star-static-prism": "M12 2l8 10-8 10L4 12z",
  "aquarius-hologram-orrery": "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zm0 4a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4z",
  "ember-crystal": "M12 2l6 8-2 12H8L6 10z",
  "obsidian-shard": "M7 2l10 5-3 15H6L3 8z",
};

const BY_KIND: Record<InventoryKind, string> = {
  keepsake: "M12 2l2.2 6.2H21l-5.2 3.8 2 6.4L12 15.2 6.2 18.4l2-6.4L3 8.2h6.8z",
  postcard: "M3 6h18v12H3zM3 8l9 5 9-5",
  seed: "M8 3h8v5l2 2v9H6v-9l2-2zM12 8v8",
  produce: "M12 21c-4 0-7-3-7-7 4 0 6-3 6-8 0 5 2 8 6 8 0 4-3 7-5 7z",
  find: "M12 2l5 7-2 13H9L7 9z",
};

function drawing(item: Pick<InventoryItem, "id" | "kind">): string {
  return BY_ID[item.id] ?? BY_KIND[item.kind];
}

/** A crisp gold glyph for one Inventory thing. Never blank. */
export function itemGlyph(item: Pick<InventoryItem, "id" | "kind">): SVGSVGElement {
  const node = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  node.setAttribute("viewBox", "0 0 24 24");
  node.setAttribute("aria-hidden", "true");
  node.classList.add("isl-inv-glyph");
  const shape = document.createElementNS("http://www.w3.org/2000/svg", "path");
  shape.setAttribute("fill", "currentColor");
  shape.setAttribute("d", drawing(item));
  node.append(shape);
  return node;
}
