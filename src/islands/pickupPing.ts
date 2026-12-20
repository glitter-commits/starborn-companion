/**
 * Pick-up pings (19/12/2026, Ruby: "why don't we have pings popping up when items are collected").
 * When something new lands in the Inventory (a crop, an ember crystal, a keepsake, a seed packet), a small card pops up
 * at the top of the screen: the item's picture, "+1 Ember crystal" and a tap-to-open "Inventory". It fades after a few seconds.
 * gainedItems is pure (tested); watchFinds wraps the island store so every save is checked, whatever screen made it.
 */
import type { KeyValueStore } from "../storage";
import type { InventoryItem } from "./inventory";

export type Gain = { item: InventoryItem; added: number };

/** What went up between two Inventory snapshots. Things sold or used up never ping. */
export function gainedItems(before: InventoryItem[], after: InventoryItem[]): Gain[] {
  const had = new Map(before.map((item) => [item.kind + ":" + item.id, item.count]));
  const gains: Gain[] = [];
  for (const item of after) {
    const added = item.count - (had.get(item.kind + ":" + item.id) ?? 0);
    if (added > 0) gains.push({ item, added });
  }
  return gains;
}

export function pingLine(gain: Gain): string {
  return `+${gain.added} ${gain.item.name}`;
}

const SHOW_MS = 3200;
let host: HTMLElement | null = null;

/** Any screen can ask for the Inventory (the walk's bag button, the top-bar tab); the island code listens and opens it. */
export const OPEN_INVENTORY_EVENT = "starborn:open-inventory";
export type InventoryRequest = { shards?: () => number | null };
export function requestInventory(detail: InventoryRequest = {}): void {
  if (typeof document !== "undefined") document.dispatchEvent(new CustomEvent<InventoryRequest>(OPEN_INVENTORY_EVENT, { detail }));
}

/**
 * The 3D walks open as full-screen modal dialogs, and the browser always paints those above everything in the page,
 * whatever the z-index (20/12/2026: this is why Ruby never saw a ping). So the pings sit inside the topmost open dialog.
 */
function pingHost(): HTMLElement {
  if (!host) {
    host = document.createElement("div");
    host.className = "pickup-pings";
    host.setAttribute("role", "status");
    host.setAttribute("aria-live", "polite");
  }
  const open = [...document.querySelectorAll<HTMLDialogElement>("dialog[open]")];
  const parent = open[open.length - 1] ?? document.body;
  if (host.parentElement !== parent) parent.append(host);
  return host;
}

/** Pops one ping per gain. onOpen opens the Inventory when the ping is tapped. */
export function showPings(gains: Gain[], onOpen: () => void): void {
  if (!gains.length || typeof document === "undefined") return;
  const box = pingHost();
  for (const gain of gains.slice(0, 3)) {
    const ping = document.createElement("button");
    ping.type = "button";
    ping.className = "pickup-ping";
    ping.dataset.kind = gain.item.kind;
    if (gain.item.icon) {
      const img = document.createElement("img");
      img.src = "./" + gain.item.icon;
      img.alt = "";
      img.width = 36;
      img.height = 36;
      ping.append(img);
    } else {
      const gem = document.createElement("span");
      gem.className = "pickup-ping-gem";
      ping.append(gem);
    }
    const text = document.createElement("span");
    text.className = "pickup-ping-text";
    const line = document.createElement("strong");
    line.textContent = pingLine(gain);
    const sub = document.createElement("span");
    sub.textContent = "Added to your Inventory · tap to open";
    text.append(line, sub);
    ping.append(text);
    ping.addEventListener("click", () => {
      ping.remove();
      onOpen();
    });
    box.append(ping);
    window.setTimeout(() => ping.classList.add("pickup-ping-out"), SHOW_MS);
    window.setTimeout(() => ping.remove(), SHOW_MS + 400);
  }
}

/**
 * Wraps a store so that after each save the Inventory is read again and anything new pings.
 * read() returns the current Inventory; open() shows it.
 */
export function watchFinds(store: KeyValueStore, read: (s: KeyValueStore) => InventoryItem[], open: () => void): KeyValueStore {
  let last = safeRead(store, read);
  setCount(last);
  return {
    getItem: (key) => store.getItem(key),
    setItem: (key, value) => {
      store.setItem(key, value);
      const now = safeRead(store, read);
      showPings(gainedItems(last, now), open);
      last = now;
      setCount(now);
    },
  };
}

/** How many things are in the Inventory, for the count bubble on the walk's bag button. */
export const INVENTORY_COUNT_EVENT = "starborn:inventory-count";
let count = 0;
export function inventoryCount(): number {
  return count;
}
function setCount(items: InventoryItem[]): void {
  const next = items.reduce((sum, item) => sum + item.count, 0);
  if (next === count) return;
  count = next;
  if (typeof document !== "undefined") document.dispatchEvent(new CustomEvent(INVENTORY_COUNT_EVENT));
}

function safeRead(store: KeyValueStore, read: (s: KeyValueStore) => InventoryItem[]): InventoryItem[] {
  try {
    return read(store);
  } catch {
    return [];
  }
}
