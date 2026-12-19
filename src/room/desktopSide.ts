/**
 * Desktop sidebar extras (19/12/2026, Ruby: "this and these on the sidebar on desktop").
 * From 1000px wide, the Islands portal card, the "Dress them" picker and the three hub cards
 * (The goal, From the chart, Natal chart) move into the left sidebar (#homeNav). Below 1000px
 * they go back where they were, so the phone layout is unchanged. Nodes are moved, not copied,
 * so their click handlers keep working. The picker is re-made on every room paint, so a watcher
 * on #homeSide moves each new one across and drops the stale one.
 */
export const DESKTOP_SIDE_QUERY = "(min-width: 1000px)";

export function mountDesktopSide(): void {
  const nav = document.querySelector<HTMLElement>("#homeNav");
  const side = document.querySelector<HTMLElement>("#homeSide");
  const teaser = document.querySelector<HTMLElement>("#islandsTeaser");
  const hub = document.querySelector<HTMLElement>("#homeCard .home-hub");
  if (!nav || !side || !teaser || !hub || typeof matchMedia !== "function" || nav.querySelector(".side-extra")) return;
  const media = matchMedia(DESKTOP_SIDE_QUERY);

  const slot = document.createElement("div");
  slot.className = "side-extra";
  const pickerSlot = document.createElement("div");
  pickerSlot.className = "side-picker";
  const teaserHome = document.createComment("islands teaser");
  const hubHome = document.createComment("home hub");
  teaser.before(teaserHome);
  hub.before(hubHome);
  let pickerHome: Comment | undefined;

  function movePicker(): void {
    const picker = side!.querySelector<HTMLElement>(".shade-picker");
    if (!picker) return;
    pickerHome = document.createComment("shade picker");
    picker.before(pickerHome);
    pickerSlot.replaceChildren(picker);
  }

  function apply(): void {
    if (media.matches) {
      slot.replaceChildren(teaser!, pickerSlot, hub!);
      if (!slot.isConnected) nav!.append(slot);
      movePicker();
    } else {
      teaserHome.after(teaser!);
      hubHome.after(hub!);
      const picker = pickerSlot.firstElementChild;
      if (picker && pickerHome?.isConnected) pickerHome.after(picker);
      pickerSlot.replaceChildren();
      pickerHome?.remove();
      pickerHome = undefined;
      slot.remove();
    }
  }

  new MutationObserver((records) => {
    if (!media.matches) return;
    // Our own move (the picker out, its place-holder in) is not a repaint.
    const ours = (n: Node) => n === pickerSlot.firstElementChild || (n.nodeType === Node.COMMENT_NODE && (n as Comment).data === "shade picker");
    // Anything else means the room repainted #homeSide: the picker in the sidebar is stale (or this view has none).
    if (records.some((r) => [...r.addedNodes, ...r.removedNodes].some((n) => !ours(n)))) {
      pickerSlot.replaceChildren();
      pickerHome?.remove();
      pickerHome = undefined;
      movePicker();
    }
  }).observe(side, { childList: true });

  media.addEventListener("change", apply);
  apply();
}
