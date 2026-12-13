/**
 * Friends panel (Phase 4B). Lazy-loaded: none of this is in the main bundle, and nothing here
 * talks to the server until the player turns sharing on, joins a circle or uses a recovery code.
 * Everything other people wrote is rendered with textContent only.
 */
import { castChart } from "../chart";
import type { Companion, KeyValueStore } from "../storage";
import { civilDateInput } from "../time";
import { ShareApi, type CircleView, type FriendCard } from "./api";
import { bigThreeSigns, buildShareCard, describePositions, longDate } from "./shareCard";
import { COPY, PRIVACY_SENTENCE, errorText, fill } from "./shareCopy";
import { friendGossip, ShareService } from "./shareService";
import { parseRecoveryCode, recoveryCode } from "./recovery";

export type FriendsDeps = {
  store: KeyValueStore;
  current: () => Companion | null;
  roster: () => readonly Companion[];
  now: () => Date;
  announce: (text: string) => void;
  /** Friends' birth places, and the cards those places came from (session memory only). */
  onFriends: (
    pins: { cardId: string; name: string; label: string; lat: number; lon: number; circle: string }[],
    cards: FriendCard[],
  ) => void;
  fetchImpl?: typeof fetch;
};

let service: ShareService | null = null;

export function shareService(deps: Pick<FriendsDeps, "store" | "fetchImpl">): ShareService {
  service ??= new ShareService(new ShareApi((input, init) => (deps.fetchImpl ?? fetch)(input, init)), deps.store);
  return service;
}

/** Called on app open when starborn.share.v1 has work queued (no request otherwise). */
export async function maintainShares(deps: FriendsDeps): Promise<void> {
  await shareService(deps).maintain(deps.roster());
}

export async function letGoShared(deps: FriendsDeps, companionId: string): Promise<void> {
  await shareService(deps).letGo(companionId);
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * "Show in the Starborn gallery" tickbox (ADMIN-AND-GALLERY-SPEC.md section 4). Unticked unless the player
 * ticks it. Hatchery mode for kids: the app has no kids/family setting today, so there is nothing to hide it
 * behind yet. When one exists, skip this tickbox while it is on.
 */
function galleryTickbox(checked: boolean, onChange: (value: boolean) => void, idSuffix: string): HTMLElement {
  const wrap = el("div", "share-gallery");
  const input = el("input");
  input.type = "checkbox";
  input.id = "shareGallery-" + idSuffix;
  input.checked = checked;
  input.addEventListener("change", () => onChange(input.checked));
  const label = el("label", "share-gallery-label");
  label.htmlFor = input.id;
  label.append(el("strong", undefined, COPY.galleryLabel), " ", el("span", "hint", COPY.galleryHint));
  wrap.append(input, label);
  return wrap;
}

function button(text: string, onClick: () => void, className = "button"): HTMLButtonElement {
  const node = el("button", className, text);
  node.type = "button";
  node.addEventListener("click", onClick);
  return node;
}

export function openFriends(deps: FriendsDeps): void {
  const dialog = document.querySelector<HTMLDialogElement>("#friendsDialog");
  const screen = document.querySelector<HTMLElement>("#friendsScreen");
  const preview = document.querySelector<HTMLDialogElement>("#sharePreview");
  if (!dialog || !screen || !preview) return;
  const svc = shareService(deps);
  const views = new Map<string, CircleView>();
  let notice = "";
  let showRecovery = false;
  let askStop = false;
  let askDeleteAll = false;
  /** Circle id whose Delete circle confirmation is open (null when none). */
  let askDeleteCircle: string | null = null;
  let removedPrompt: { circleId: string; name: string; circle: string } | null = null;
  let busy = false;

  const say = (text: string) => {
    notice = text;
    deps.announce(text);
  };

  async function run(task: () => Promise<void>): Promise<void> {
    if (busy) return;
    busy = true;
    try {
      await task();
    } finally {
      busy = false;
      paint();
    }
  }

  function pushPins(): void {
    const pins: Parameters<FriendsDeps["onFriends"]>[0] = [];
    const cards: FriendCard[] = [];
    const mine = new Set(Object.values(svc.save.cards).map((entry) => entry.cardId));
    for (const view of views.values()) {
      for (const card of view.cards) {
        if (mine.has(card.cardId) || svc.save.blocked.includes(card.cardId) || pins.some((p) => p.cardId === card.cardId)) continue;
        pins.push({ cardId: card.cardId, name: card.name, label: card.birthPlace.label, lat: card.birthPlace.lat, lon: card.birthPlace.lon, circle: view.circle.name });
        cards.push(card);
      }
    }
    deps.onFriends(pins, cards);
  }

  async function loadCircles(companion: Companion): Promise<void> {
    const entry = svc.entry(companion.id);
    if (!entry) return;
    for (const circle of [...entry.circles]) {
      const result = await svc.readCircle(companion.id, circle.circleId);
      if (result.ok) views.set(circle.circleId, result.value);
      else {
        views.delete(circle.circleId);
        if (result.code !== "not_found") say(errorText(result.code));
      }
    }
    pushPins();
  }

  function openPreview(companion: Companion): void {
    const built = buildShareCard(companion);
    if (!built.ok) {
      say(built.reason === "chart" ? errorText("server_error") : COPY.nameBlocked);
      paint();
      return;
    }
    const body = built.body;
    const box = el("div", "share-preview");
    const title = el("h2", "phone-title", fill(COPY.previewTitle, { name: body.name }));
    title.id = "sharePreviewTitle";
    const rows = el("dl", "share-rows");
    const row = (label: string, value: string, note?: string) => {
      const dd = el("dd", undefined, value);
      if (note) dd.append(el("span", "hint share-note", " " + note));
      rows.append(el("dt", undefined, label), dd);
    };
    row(COPY.previewName, body.name);
    row(COPY.previewChart, describePositions(body.chartPositions), COPY.previewChartNote);
    row(COPY.previewPlace, body.placeLabel, COPY.previewPlaceNote);
    row(COPY.previewHatched, longDate(body.hatchedOn), COPY.previewHatchedNote);
    let showcase = false;
    const gallery = galleryTickbox(false, (value) => { showcase = value; }, "preview");
    const stays = el("div");
    stays.append(el("p", "share-label", COPY.previewStays), el("p", "hint", COPY.previewStaysList));
    const actions = el("div", "form-actions");
    const no = button(COPY.notNow, () => preview!.close("no"));
    const yes = button(fill(COPY.shareIt, { name: body.name }), () => preview!.close("yes"));
    actions.append(no, yes);
    box.append(
      title,
      el("p", undefined, COPY.previewLead),
      rows,
      gallery,
      el("p", "share-privacy", PRIVACY_SENTENCE),
      stays,
      el("p", "hint", COPY.previewNote),
      el("p", "hint", COPY.previewDelete),
      el("p", "hint", COPY.previewInvite),
      el("p", "hint", COPY.previewTeam),
      privacyLink(),
      actions,
    );
    preview!.replaceChildren(box);
    preview!.returnValue = "";
    preview!.onclose = () => {
      if (preview!.returnValue !== "yes") {
        paint();
        return;
      }
      void run(async () => {
        const result = await svc.share(companion, { showcase });
        if (result.ok) {
          showRecovery = true;
          say(fill(COPY.shared, { name: companion.name }));
        } else say(errorText(result.code));
      });
    };
    preview!.showModal();
    no.focus();
  }

  function privacyLink(): HTMLAnchorElement {
    const link = el("a", "share-link", COPY.privacyLink);
    link.href = "./privacy.html";
    link.target = "_blank";
    link.rel = "noopener";
    return link;
  }

  function recoveryBlock(companion: Companion): HTMLElement {
    const entry = svc.entry(companion.id)!;
    const box = el("section", "share-box");
    box.append(el("h3", "share-label", COPY.recoveryTitle));
    if (!showRecovery) {
      box.append(button(COPY.recoveryShow, () => { showRecovery = true; paint(); }));
      return box;
    }
    const code = recoveryCode(entry);
    const out = el("output", "share-code", code);
    out.setAttribute("aria-label", COPY.recoveryTitle);
    const actions = el("div", "form-actions");
    actions.append(
      button(COPY.recoveryCopy, () => {
        void navigator.clipboard?.writeText(code).then(() => { say(COPY.recoveryCopied); paint(); }, () => undefined);
      }),
      button(COPY.recoveryDone, () => { showRecovery = false; paint(); }),
    );
    box.append(el("p", "hint", fill(COPY.recoveryHint, { name: companion.name })), out, actions);
    return box;
  }

  function memberRow(companion: Companion, view: CircleView, card: FriendCard, amCreator: boolean): HTMLLIElement {
    const mine = svc.entry(companion.id)?.cardId === card.cardId;
    const item = el("li", "share-member");
    const words = el("div");
    words.append(
      el("p", "share-name", card.name + (mine ? " " + COPY.you : "")),
      el("p", "hint", bigThreeSigns(card.chartPositions)),
      el("p", "hint", fill("Born in {place}", { place: card.birthPlace.label })),
    );
    if (view.circle.creatorCardId === card.cardId) words.append(el("p", "hint share-creator", COPY.creator));
    item.append(words);
    if (!mine) {
      const actions = el("div", "form-actions");
      actions.append(button(COPY.block, () => {
        svc.block(card.cardId);
        view.cards = view.cards.filter((c) => c.cardId !== card.cardId);
        pushPins();
        paint();
      }));
      if (amCreator) {
        actions.append(button(COPY.remove, () => void run(async () => {
          const result = await svc.removeMember(companion.id, view.circle.circleId, card.cardId);
          if (!result.ok) return say(errorText(result.code));
          view.cards = view.cards.filter((c) => c.cardId !== card.cardId);
          view.circle.size = Math.max(0, view.circle.size - 1);
          removedPrompt = { circleId: view.circle.circleId, name: card.name, circle: view.circle.name };
          say(fill(COPY.removedTitle, { name: card.name, circle: view.circle.name }));
          pushPins();
        })));
      }
      item.append(actions);
    }
    return item;
  }

  function circleBlock(companion: Companion, circle: { circleId: string; name: string }): HTMLElement {
    const entry = svc.entry(companion.id)!;
    const view = views.get(circle.circleId);
    const box = el("section", "share-box share-circle");
    box.dataset.circle = circle.circleId;
    box.append(el("h3", "share-label", circle.name));
    if (!view) {
      box.append(el("p", "hint", COPY.loading));
      return box;
    }
    const amCreator = view.circle.creatorCardId === entry.cardId;
    box.append(el("p", "hint", fill(COPY.members, { count: view.circle.size, max: view.circle.maxSize })));
    const code = svc.latestCode(circle.circleId);
    if (amCreator && code) {
      box.append(el("p", "share-code", fill(COPY.inviteCode, { code })), el("p", "hint", COPY.inviteHint));
    }
    if (removedPrompt && removedPrompt.circleId === circle.circleId) {
      const prompt = el("div", "share-prompt");
      prompt.setAttribute("role", "alert");
      const actions = el("div", "form-actions");
      actions.append(
        button(COPY.rotate, () => void run(async () => {
          const result = await svc.rotateCode(companion.id, circle.circleId);
          removedPrompt = null;
          say(result.ok ? fill(COPY.rotated, { code: result.value.inviteCode }) : errorText(result.code));
        }), "button primary"),
        button(COPY.removedLater, () => { removedPrompt = null; paint(); }),
      );
      prompt.append(el("p", "share-name", fill(COPY.removedTitle, { name: removedPrompt.name, circle: removedPrompt.circle })), el("p", undefined, COPY.removedRotate), actions);
      box.append(prompt);
    }
    const list = el("ul", "share-members");
    for (const card of view.cards) list.append(memberRow(companion, view, card, amCreator));
    box.append(list);

    let natal = null;
    try {
      natal = castChart(new Date(companion.born), companion.place.lat, companion.place.lon);
    } catch {
      natal = null;
    }
    if (natal) {
      const today = civilDateInput(deps.now(), companion.place.tz);
      const friends = view.cards.filter((c) => c.cardId !== entry.cardId);
      const lines = friendGossip(companion.id, natal, friends, today, svc.save.blocked);
      if (lines.length > 0) {
        box.append(el("p", "share-label", COPY.gossipTitle));
        for (const line of lines) box.append(el("p", "bubble share-gossip", line));
      }
    }

    const actions = el("div", "form-actions");
    if (amCreator) {
      const promptOpen = Boolean(removedPrompt && removedPrompt.circleId === circle.circleId);
      // While the remove -> rotate prompt is open, its own Rotate button is the only one shown.
      if (!promptOpen) {
        actions.append(button(COPY.rotate, () => void run(async () => {
          const result = await svc.rotateCode(companion.id, circle.circleId);
          say(result.ok ? fill(COPY.rotated, { code: result.value.inviteCode }) : errorText(result.code));
        })));
      }
      const others = view.cards.filter((c) => c.cardId !== entry.cardId);
      if (others.length > 0) {
        const label = el("label", "field", COPY.handOverTo);
        const select = el("select");
        for (const other of others) {
          const option = el("option", undefined, other.name);
          option.value = other.cardId;
          select.append(option);
        }
        label.append(select);
        actions.append(label, button(COPY.handOver, () => void run(async () => {
          const target = others.find((o) => o.cardId === select.value);
          const result = await svc.transferCreator(companion.id, circle.circleId, select.value);
          if (!result.ok) return say(errorText(result.code));
          view.circle.creatorCardId = select.value;
          say(fill(COPY.handedOver, { name: target?.name ?? "", circle: circle.name }));
        })));
      }
    }
    actions.append(button(COPY.leave, () => void run(async () => {
      const result = await svc.leaveCircle(companion.id, circle.circleId);
      if (!result.ok) return say(errorText(result.code));
      views.delete(circle.circleId);
      pushPins();
      say(fill(COPY.left, { name: companion.name, circle: circle.name }));
    })));
    box.append(actions);
    if (amCreator) {
      const danger = el("div", "share-danger-zone");
      if (askDeleteCircle === circle.circleId) {
        const confirm = el("div", "share-prompt share-danger-confirm");
        confirm.setAttribute("role", "alert");
        const row = el("div", "form-actions");
        const keep = button(COPY.deleteCircleNo, () => { askDeleteCircle = null; paint(); });
        row.append(
          keep,
          button(COPY.deleteCircleYes, () => void run(async () => {
            askDeleteCircle = null;
            const result = await svc.deleteCircle(companion.id, circle.circleId);
            if (!result.ok) return say(errorText(result.code));
            views.delete(circle.circleId);
            pushPins();
            say(fill(COPY.circleDeleted, { circle: circle.name }));
          }), "button share-danger"),
        );
        confirm.append(el("p", undefined, fill(COPY.deleteCircleAsk, { circle: circle.name })), row);
        danger.append(confirm);
        queueMicrotask(() => keep.focus());
      } else {
        danger.append(button(COPY.deleteCircle, () => { askDeleteCircle = circle.circleId; paint(); }, "button share-danger"));
      }
      box.append(danger);
    }
    return box;
  }

  function circlesBlock(companion: Companion): HTMLElement {
    const box = el("section", "share-box");
    box.append(el("h3", "share-label", COPY.circlesTitle));
    const entry = svc.entry(companion.id);
    if (!entry || !entry.shared) {
      box.append(el("p", "hint", fill(COPY.circlesNeedShare, { name: companion.name })));
      return box;
    }
    const create = el("form", "share-form");
    const createLabel = el("label", "field", COPY.createLabel);
    const createInput = el("input");
    createInput.id = "circleName";
    createInput.maxLength = 40;
    createInput.autocomplete = "off";
    createLabel.append(createInput);
    const createButton = el("button", "button", COPY.createButton);
    createButton.type = "submit";
    create.append(createLabel, createButton);
    create.addEventListener("submit", (event) => {
      event.preventDefault();
      void run(async () => {
        const result = await svc.createCircle(companion.id, createInput.value);
        if (!result.ok) return say(result.code === "too_long" ? fill(COPY.nameTooLong, { max: 40 }) : errorText(result.code));
        await loadCircles(companion);
        say(fill(COPY.inviteCode, { code: result.value.inviteCode }));
      });
    });
    const join = el("form", "share-form");
    const joinLabel = el("label", "field", COPY.joinLabel);
    const joinInput = el("input");
    joinInput.id = "inviteCode";
    joinInput.placeholder = COPY.joinPlaceholder;
    joinInput.autocomplete = "off";
    joinInput.spellcheck = false;
    joinInput.maxLength = 20;
    joinLabel.append(joinInput);
    const joinButton = el("button", "button", COPY.joinButton);
    joinButton.type = "submit";
    join.append(joinLabel, joinButton);
    join.addEventListener("submit", (event) => {
      event.preventDefault();
      void run(async () => {
        const result = await svc.joinCircle(companion.id, joinInput.value);
        if (!result.ok) return say(errorText(result.code));
        await loadCircles(companion);
        say(result.value.name);
      });
    });
    box.append(create, join);
    for (const circle of entry.circles) box.append(circleBlock(companion, circle));
    return box;
  }

  function blockedBlock(): HTMLElement {
    const box = el("section", "share-box");
    box.append(el("h3", "share-label", COPY.blockedTitle), el("p", "hint", COPY.blockedNote));
    if (svc.save.blocked.length === 0) box.append(el("p", "hint", COPY.blockedNone));
    const list = el("ul", "share-members");
    for (const cardId of svc.save.blocked) {
      const item = el("li", "share-member");
      item.append(el("p", "hint", "Card " + cardId.slice(0, 6)), button(COPY.unblock, () => { svc.unblock(cardId); paint(); }));
      list.append(item);
    }
    box.append(list);
    return box;
  }

  function dangerBlock(): HTMLElement {
    const box = el("section", "share-box");
    if (askDeleteAll) {
      const actions = el("div", "form-actions");
      actions.append(
        button(COPY.deleteAllNo, () => { askDeleteAll = false; paint(); }),
        button(COPY.deleteAllYes, () => void run(async () => {
          askDeleteAll = false;
          const result = await svc.deleteEverything();
          if (!result.ok) return say(errorText(result.code));
          views.clear();
          pushPins();
          say(result.value === "queued" ? fill(COPY.queued, { name: "every" }) : COPY.deleteAllDone);
        })),
      );
      box.append(el("p", undefined, COPY.deleteAllAsk), actions);
    } else {
      box.append(button(COPY.deleteAll, () => { askDeleteAll = true; paint(); }));
    }
    const restore = el("form", "share-form");
    const label = el("label", "field", COPY.restoreTitle);
    const input = el("input");
    input.id = "recoveryInput";
    input.autocomplete = "off";
    input.spellcheck = false;
    label.append(input);
    const go = el("button", "button", COPY.restoreButton);
    go.type = "submit";
    restore.append(label, el("p", "hint", COPY.restoreHint), go);
    restore.addEventListener("submit", (event) => {
      event.preventDefault();
      const parsed = parseRecoveryCode(input.value);
      if (!parsed) {
        say(COPY.restoreBad);
        paint();
        return;
      }
      void run(async () => {
        const result = await svc.deleteWithRecovery(parsed);
        say(result.ok ? (result.value === "deleted" ? COPY.restoreDone : COPY.restoreGone) : errorText(result.code));
      });
    });
    box.append(restore);
    return box;
  }

  function paint(): void {
    const companion = deps.current();
    screen!.replaceChildren();
    const wrap = el("div", "share-panel");
    wrap.append(el("p", "hint", COPY.intro), privacyLink());
    const live = el("p", "share-notice", notice);
    live.setAttribute("role", "status");
    wrap.append(live);
    if (companion) {
      const entry = svc.entry(companion.id);
      const shared = Boolean(entry?.shared);
      const toggle = el("button", "button share-toggle", fill(COPY.toggle, { name: companion.name }));
      toggle.type = "button";
      toggle.setAttribute("role", "switch");
      toggle.setAttribute("aria-checked", shared ? "true" : "false");
      toggle.addEventListener("click", () => {
        if (shared) { askStop = true; paint(); } else openPreview(companion);
      });
      wrap.append(toggle, el("p", "hint", fill(shared ? COPY.toggleOn : COPY.toggleOff, { name: companion.name })));
      if (entry && shared) {
        // The same gallery tickbox, so the choice can be changed later.
        wrap.append(galleryTickbox(Boolean(entry.showcase), (value) => void run(async () => {
          const result = await svc.setShowcase(companion, value);
          say(result.ok ? fill(result.value ? COPY.galleryOn : COPY.galleryOff, { name: companion.name }) : errorText(result.code));
        }), "panel"));
      }
      if (askStop) {
        const box = el("div", "share-prompt");
        const actions = el("div", "form-actions");
        const del = button(COPY.stopDelete, () => void run(async () => {
          askStop = false;
          const result = await svc.stop(companion.id, "delete");
          if (!result.ok) return say(errorText(result.code));
          views.clear();
          pushPins();
          say(fill(result.value === "queued" ? COPY.queued : COPY.deletedCard, { name: companion.name }));
        }), "button primary");
        actions.append(del, button(COPY.stopKeep, () => void run(async () => {
          askStop = false;
          await svc.stop(companion.id, "keep");
          say(fill(COPY.keptCard, { name: companion.name }));
        })));
        box.append(el("p", "share-name", fill(COPY.stopTitle, { name: companion.name })), el("p", undefined, COPY.stopAsk), actions);
        wrap.append(box);
        queueMicrotask(() => del.focus());
      }
      if (entry) {
        wrap.append(recoveryBlock(companion));
        wrap.append(button(COPY.deleteCard, () => void run(async () => {
          const result = await svc.deleteCard(companion.id);
          if (!result.ok) return say(errorText(result.code));
          views.clear();
          pushPins();
          say(fill(result.value === "queued" ? COPY.queued : COPY.deletedCard, { name: companion.name }));
        })));
      }
      wrap.append(circlesBlock(companion));
    }
    wrap.append(blockedBlock(), dangerBlock());
    screen!.append(wrap);
  }

  views.clear();
  paint();
  if (!dialog.open) dialog.showModal();
  const companion = deps.current();
  if (companion && svc.entry(companion.id)?.circles.length) void run(() => loadCircles(companion));
}
