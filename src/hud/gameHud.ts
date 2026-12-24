import { requestInventory } from "../islands/pickupPing";
import "./gameHud.css";

/**
 * Game HUD for the companion page. The room stays the stage. Action buttons open centred panels
 * instead of a scrolling sidebar. Existing nodes are moved, not copied, so their handlers keep working.
 */

const DESKTOP_QUERY = "(min-width: 1000px)";

const TAB_LABELS = [
  ["head", "Head"],
  ["outfit", "Outfit"],
  ["signs", "Signs"],
  ["colours", "Colours"],
  ["charms", "Charms"],
  ["rooms", "Rooms"],
] as const;

type TabId = (typeof TAB_LABELS)[number][0];

type PanelSpec = { title: string; selectors: readonly string[] };

const PANELS: Record<"care" | "chart" | "today" | "starlings", PanelSpec> = {
  care: { title: "Care", selectors: ["#goalCard"] },
  chart: { title: "Chart", selectors: [".traits-card", ".wheel-card"] },
  today: { title: "Today's sky", selectors: [".card.sky", "#diary"] },
  starlings: { title: "Your Starlings", selectors: ["#roster"] },
};

let started = false;
let scanning = false;

function icon(path: string): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const shape = document.createElementNS("http://www.w3.org/2000/svg", "path");
  shape.setAttribute("fill", "currentColor");
  shape.setAttribute("d", path);
  svg.append(shape);
  return svg;
}

const ICONS = {
  care: "M12 21s-7-4.4-7-10a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 5.6-7 10-7 10z",
  chart: "M12 2l2.2 6.6H21l-5.4 4 2.1 6.6L12 15.8 6.3 19.2 8.4 12.6 3 8.6h6.8z",
  today: "M12 4a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm-1 12h2v3h3v2H8v-2h3z",
  starlings: "M12 3l1.6 4.8H18l-4 3 1.6 4.8L12 12.8 8.4 15.6 10 10.8l-4-3h4.4z",
  dress: "M8 3h8l1 4-2 2 5 12H4L9 9 7 7z",
} as const;

function dockButton(label: string, path: string, onClick: () => void, className: string): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "button game-dock-btn " + className;
  const caption = document.createElement("span");
  caption.textContent = label;
  button.append(icon(path), caption);
  button.addEventListener("click", onClick);
  return button;
}

function taggedAncestor(node: HTMLElement): boolean {
  return Boolean(node.parentElement?.closest("[data-tab-panel]"));
}

function tagWardrobe(root: ParentNode): void {
  root.querySelector<HTMLElement>(".pilot-group")?.setAttribute("data-tab-panel", "rooms");
  root.querySelector<HTMLElement>(".shade-groups")?.setAttribute("data-tab-panel", "colours");
  for (const group of root.querySelectorAll<HTMLElement>(".shade-group")) {
    if (taggedAncestor(group) || group.hasAttribute("data-tab-panel")) continue;
    if (group.querySelector('[data-mode="head"]')) group.setAttribute("data-tab-panel", "head");
    else if (group.querySelector('[data-mode="body"]')) group.setAttribute("data-tab-panel", "outfit");
    else if (group.querySelector(".charm-choice")) group.setAttribute("data-tab-panel", "charms");
  }
  for (const node of root.querySelectorAll<HTMLElement>(".source-group, .source-hint, .source-note")) {
    if (taggedAncestor(node)) continue;
    node.setAttribute("data-tab-panel", "signs");
  }
}

function showWardrobeTab(picker: HTMLElement, id: string): void {
  for (const panel of picker.querySelectorAll<HTMLElement>("[data-tab-panel]")) {
    panel.dataset.shown = panel.getAttribute("data-tab-panel") === id ? "true" : "false";
  }
  for (const tab of picker.querySelectorAll<HTMLButtonElement>(".wardrobe-tab")) {
    const on = tab.dataset.tab === id;
    tab.setAttribute("aria-selected", on ? "true" : "false");
    tab.tabIndex = on ? 0 : -1;
  }
}

/** Turns the Dress them details element into a centred wardrobe, once. Sign choices stay visible on open. */
export function enhanceWardrobe(picker: HTMLElement): void {
  if (picker.dataset.wardrobe === "on") return;
  const summary = picker.querySelector("summary");
  if (!summary) return;
  picker.dataset.wardrobe = "on";

  const sheet = document.createElement("div");
  sheet.className = "wardrobe-sheet";
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-labelledby", "wardrobeTitle");
  const head = document.createElement("div");
  head.className = "wardrobe-head";
  const title = document.createElement("h2");
  title.id = "wardrobeTitle";
  title.textContent = "Dress them";
  const close = document.createElement("button");
  close.type = "button";
  close.className = "wardrobe-close";
  close.textContent = "×";
  close.setAttribute("aria-label", "Close Dress them");
  close.addEventListener("click", () => {
    if (picker instanceof HTMLDetailsElement) picker.open = false;
  });
  head.append(title, close);

  const layout = document.createElement("div");
  layout.className = "wardrobe-layout";
  const preview = document.createElement("div");
  preview.className = "wardrobe-preview";
  const controls = document.createElement("div");
  controls.className = "wardrobe-controls";
  const tablist = document.createElement("div");
  tablist.className = "wardrobe-tabs";
  tablist.setAttribute("role", "tablist");
  tablist.setAttribute("aria-label", "Dress them");
  const panels = document.createElement("div");
  panels.className = "wardrobe-panels";

  const moving = [...picker.children].filter((node) => node !== summary);
  panels.append(...moving);
  const blurb = [...panels.children].find((node) => node instanceof HTMLElement && node.classList.contains("hint"));
  if (blurb) head.append(blurb);
  const outfit = panels.querySelector(".outfit-preview");
  if (outfit) preview.append(outfit);
  tagWardrobe(panels);

  const present = new Set(
    [...panels.querySelectorAll("[data-tab-panel]")].map((node) => node.getAttribute("data-tab-panel")),
  );
  const first: TabId | undefined = present.has("signs") ? "signs" : (TAB_LABELS.find(([id]) => present.has(id))?.[0]);
  for (const [id, label] of TAB_LABELS) {
    if (!present.has(id)) continue;
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = "wardrobe-tab";
    tab.dataset.tab = id;
    tab.textContent = label;
    tab.setAttribute("role", "tab");
    tab.addEventListener("click", () => showWardrobeTab(picker, id));
    tab.addEventListener("keydown", event => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const tabs = [...tablist.querySelectorAll("button")];
      const step = event.key === "ArrowLeft" ? -1 : 1;
      const next = tabs[(tabs.indexOf(tab) + step + tabs.length) % tabs.length];
      next.click();
      next.focus();
    });
    tablist.append(tab);
  }

  controls.append(tablist, panels);
  layout.append(preview, controls);
  sheet.append(head, layout);
  picker.append(sheet);
  if (first) showWardrobeTab(picker, first);
  picker.addEventListener("click", (event) => {
    if (event.target === picker && picker instanceof HTMLDetailsElement) picker.open = false;
  });
  picker.addEventListener("toggle", () => {
    if (picker instanceof HTMLDetailsElement && picker.open) close.focus({preventScroll:true});
  });
}

function openPanel(spec: PanelSpec, opener: HTMLElement | null): void {
  const nodes = spec.selectors
    .map((selector) => document.querySelector<HTMLElement>(selector))
    .filter((node): node is HTMLElement => Boolean(node));
  if (!nodes.length) return;
  document.querySelector<HTMLDialogElement>("dialog.game-modal")?.close();
  const marks = nodes.map((node) => {
    const mark = document.createComment("game panel");
    node.before(mark);
    return { node, mark };
  });
  const dialog = document.createElement("dialog");
  dialog.className = "game-modal";
  dialog.setAttribute("aria-label", spec.title);
  const sheet = document.createElement("div");
  sheet.className = "game-modal-sheet";
  const head = document.createElement("div");
  head.className = "game-modal-head";
  const title = document.createElement("h2");
  title.textContent = spec.title;
  const close = document.createElement("button");
  close.type = "button";
  close.className = "game-modal-close";
  close.textContent = "Close";
  close.setAttribute("aria-label", "Close " + spec.title);
  close.addEventListener("click", () => dialog.close());
  head.append(title, close);
  const body = document.createElement("div");
  body.className = "game-modal-body";
  body.append(...nodes);
  sheet.append(head, body);
  dialog.append(sheet);
  const restore = (): void => {
    for (const { node, mark } of marks) {
      if (mark.isConnected) mark.after(node);
      mark.remove();
    }
    dialog.remove();
    opener?.focus();
  };
  dialog.addEventListener("close", restore);
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  document.body.append(dialog);
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
  close.focus();
}

function bindOpener(selector: string, key: keyof typeof PANELS): void {
  const button = document.querySelector<HTMLElement>(selector);
  if (!button || button.dataset.gamePanel === key) return;
  button.dataset.gamePanel = key;
  button.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    openPanel(PANELS[key], button);
  }, true);
}

function ensureExtra(): HTMLElement | null {
  const nav = document.querySelector("#homeNav");
  if (!nav) return null;
  nav.classList.add("game-dock");
  let extra = nav.querySelector<HTMLElement>(".game-dock-extra");
  if (!extra) {
    extra = document.createElement("div");
    extra.className = "game-dock-extra";
    nav.append(extra);
  }
  if (extra.dataset.ready === "on") return extra;
  extra.dataset.ready = "on";
  // Move the real Call and Friends buttons so tests and screen readers hit the same controls.
  for (const id of ["callBtn", "friendsBtn"]) {
    const button = document.getElementById(id);
    if (!button) continue;
    button.classList.add("game-dock-btn");
    extra.append(button);
  }
  const fromActive = (key: keyof typeof PANELS): void => {
    openPanel(PANELS[key], document.activeElement instanceof HTMLElement ? document.activeElement : null);
  };
  if (document.querySelector(".card.sky")) extra.append(dockButton("Today", ICONS.today, () => fromActive("today"), "game-dock-today"));
  if (document.querySelector("#goalCard")) extra.append(dockButton("Care", ICONS.care, () => fromActive("care"), "game-dock-care"));
  if (document.querySelector(".traits-card")) extra.append(dockButton("Chart", ICONS.chart, () => fromActive("chart"), "game-dock-chart"));
  if (document.querySelector("#roster")) extra.append(dockButton("Starlings", ICONS.starlings, () => fromActive("starlings"), "game-dock-starlings"));
  return extra;
}

function syncDressProxy(): void {
  const extra = document.querySelector(".game-dock-extra");
  const summary = document.querySelector("summary.shade-title");
  if (!extra) return;
  const inNav = Boolean(summary?.closest("#homeNav"));
  const proxy = extra.querySelector<HTMLButtonElement>(".game-dress-proxy");
  if (inNav || !summary) {
    proxy?.remove();
    return;
  }
  if (proxy) return;
  const button = dockButton("Dress up", ICONS.dress, () => document.querySelector<HTMLElement>("summary.shade-title")?.click(), "game-dress-proxy");
  extra.prepend(button);
}

function cycleStarling(step: number): void {
  const buttons = [...document.querySelectorAll<HTMLButtonElement>("#roster .roster-button")];
  if (buttons.length < 2) {
    openPanel(PANELS.starlings, document.querySelector("#gameSwitch"));
    return;
  }
  const current = buttons.findIndex((button) => button.getAttribute("aria-pressed") === "true");
  const next = buttons[(current + step + buttons.length) % buttons.length];
  next?.click();
}

function goalStep(): { step: number; total: number } {
  const text = document.querySelector("#goalProgress")?.textContent ?? "";
  const match = /Step\s+(\d+)\s+of\s+(\d+)/i.exec(text);
  if (!match) return { step: 1, total: 4 };
  return { step: Number(match[1]), total: Number(match[2]) };
}

function buildHud(): { plaque: HTMLElement; strip: HTMLElement } {
  const plaque = document.createElement("div");
  plaque.id = "gameStatus";
  const portrait = document.createElement("button");
  portrait.type = "button";
  portrait.className = "game-portrait";
  portrait.setAttribute("aria-label", "Your Starlings");
  const canvas = document.createElement("canvas");
  canvas.id = "gamePortrait";
  canvas.width = 84;
  canvas.height = 84;
  portrait.append(canvas);
  portrait.addEventListener("click", () => openPanel(PANELS.starlings, portrait));
  const words = document.createElement("div");
  words.className = "game-words";
  const name = document.createElement("p");
  name.className = "game-name";
  const signs = document.createElement("p");
  signs.className = "game-signs";
  words.append(name, signs);
  const pill = document.createElement("p");
  pill.className = "game-pill";
  const switcher = document.createElement("button");
  switcher.type = "button";
  switcher.id = "gameSwitch";
  switcher.className = "game-switch";
  switcher.setAttribute("aria-label", "Next Starling");
  switcher.textContent = "›";
  switcher.addEventListener("click", () => cycleStarling(1));
  plaque.append(portrait, words, pill, switcher);

  const strip = document.createElement("div");
  strip.id = "gameStrip";
  const now = document.createElement("span");
  now.className = "game-chip";
  now.dataset.kind = "now";
  now.setAttribute("aria-hidden", "true");
  const home = document.createElement("span");
  home.className = "game-chip";
  home.dataset.kind = "home";
  home.setAttribute("aria-hidden", "true");
  const pips = document.createElement("button");
  pips.type = "button";
  pips.className = "game-pips";
  pips.addEventListener("click", () => requestInventory());
  strip.append(now, home, pips);
  return { plaque, strip };
}

const hud = typeof document === "undefined" ? null : buildHud();

function syncPortrait(): void {
  const src = document.querySelector<HTMLCanvasElement>("#roster .roster-button[aria-pressed='true'] canvas");
  const dest = document.querySelector<HTMLCanvasElement>("#gamePortrait");
  if (!src || !dest || src.width < 2) return;
  const ctx = dest.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, dest.width, dest.height);
  ctx.drawImage(src, 0, 0, dest.width, dest.height);
}

function chipText(facts: string[], prefix: string): string {
  const found = facts.find((line) => line.toLowerCase().startsWith(prefix));
  const raw = found ?? "";
  return raw.slice(prefix.length).trim().replace(/\.$/, "");
}

function setText(node: Element | null, value: string): void {
  if (node && node.textContent !== value) node.textContent = value;
}

function syncHud(): void {
  if (!hud) return;
  setText(hud.plaque.querySelector(".game-name"), document.querySelector("#cName")?.textContent ?? "");
  const bits = [...document.querySelectorAll("#big3 > div")].map((cell) => {
    const label = cell.querySelector(".hint")?.textContent ?? "";
    const glyph = cell.querySelector(".glyph")?.textContent ?? "";
    const value = cell.querySelector("b")?.textContent ?? "";
    return [label, glyph, value].filter(Boolean).join(" ");
  });
  setText(hud.plaque.querySelector(".game-signs"), bits.join("   "));
  setText(hud.plaque.querySelector(".game-pill"), document.querySelector("#statusLine")?.textContent ?? "");
  const facts = [...document.querySelectorAll(".home-facts li")].map((item) => item.textContent?.trim() ?? "").filter(Boolean);
  setText(hud.strip.querySelector('[data-kind="now"]'), chipText(facts, "right now:"));
  setText(hud.strip.querySelector('[data-kind="home"]'), chipText(facts, "home:"));
  const { step, total } = goalStep();
  const pips = hud.strip.querySelector(".game-pips");
  const label = "Collection, step " + step + " of " + total + ". Open Inventory";
  if (pips && pips.getAttribute("aria-label") !== label) {
    pips.setAttribute("aria-label", label);
    pips.replaceChildren();
    for (let index = 1; index <= total; index += 1) {
      const pip = document.createElement("i");
      if (index <= step) pip.className = "is-on";
      pips.append(pip);
    }
  }
  syncPortrait();
}

function placeHud(): void {
  if (!hud) return;
  const stage = document.querySelector<HTMLElement>("#homeStage");
  const room = stage?.dataset.view === "room" || stage?.dataset.view === undefined;
  if (!stage || !room || stage.closest("dialog")) {
    hud.plaque.remove();
    hud.strip.remove();
    return;
  }
  if (hud.plaque.parentElement !== stage) stage.append(hud.plaque);
  if (hud.strip.previousElementSibling !== stage) stage.after(hud.strip);
}

function bindFacts(): void {
  const goal = document.querySelector<HTMLElement>(".home-facts .home-goal-prop");
  if (!goal || goal.dataset.gameBound === "on") return;
  goal.dataset.gameBound = "on";
  goal.tabIndex = 0;
  goal.setAttribute("role", "button");
  const open = (): void => requestInventory();
  goal.addEventListener("click", open);
  goal.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    open();
  });
}

function scan(): void {
  if (scanning) return;
  scanning = true;
  try {
    document.body.classList.add("game-on");
    for (const picker of document.querySelectorAll<HTMLElement>(".shade-picker")) enhanceWardrobe(picker);
    ensureExtra();
    syncDressProxy();
    bindOpener("#hubGoal", "care");
    bindOpener("#hubChart", "chart");
    bindOpener("#hubWheel", "chart");
    placeHud();
    bindFacts();
    syncHud();
  } finally {
    scanning = false;
  }
}

function onKey(event: KeyboardEvent): void {
  if (event.key !== "Escape") return;
  if (document.querySelector("dialog[open]")) return;
  const picker = document.querySelector<HTMLDetailsElement>(".shade-picker[open]");
  if (!picker) return;
  event.preventDefault();
  event.stopPropagation();
  picker.open = false;
}

/** Installs the HUD once. Safe to call again: later calls only refresh. */
export function mountGameHud(): void {
  if (typeof document === "undefined") return;
  if (!started) {
    started = true;
    document.addEventListener("keydown", onKey, true);
    new MutationObserver(() => scan()).observe(document.body, { childList: true, subtree: true });
    if (typeof matchMedia === "function") matchMedia(DESKTOP_QUERY).addEventListener("change", () => scan());
  }
  scan();
}
