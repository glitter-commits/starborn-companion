/**
 * Phase 4B sharing logic, kept apart from the DOM so it can be tested. Works on starborn.share.v1
 * and the 4A API. Local first: if the server is down, nothing else in the app changes.
 */
import type { NatalChart } from "../chart";
import type { Companion, KeyValueStore } from "../storage";
import { gossipDay, gossipLine, synastryTags } from "../synastry";
import { ShareApi, ShareApiError, type Auth, type FriendCard } from "./api";
import { CHART_VERSION } from "./chartCard";
import { CIRCLE_NAME_MAX, checkSharedName } from "./names";
import { buildShareCard, natalFromPositions } from "./shareCard";
import { loadShareSave, saveShareSave, type ShareEntry, type ShareSave } from "./shareStore";

export type Outcome<T = void> = { ok: true; value: T } | { ok: false; code: string };

const ok = <T>(value: T): Outcome<T> => ({ ok: true, value });
const failed = (error: unknown): { ok: false; code: string } => ({ ok: false, code: error instanceof ShareApiError ? error.code : "server_error" });
const isOffline = (error: unknown) => error instanceof ShareApiError && (error.status === 0 || error.status === 503);
const isGone = (error: unknown) => error instanceof ShareApiError && error.status === 404;

export class ShareService {
  save: ShareSave;

  constructor(private readonly api: ShareApi, private readonly store: KeyValueStore) {
    this.save = loadShareSave(store);
  }

  private persist(): void {
    saveShareSave(this.store, this.save);
  }

  entry(companionId: string): ShareEntry | undefined {
    const entry = this.save.cards[companionId];
    return entry && !entry.pendingDelete ? entry : undefined;
  }

  isShared(companionId: string): boolean {
    return Boolean(this.entry(companionId)?.shared);
  }

  /**
   * Upload the basic card (after the pre-share summary). Returns the recovery entry.
   * showcase is the "Show in the Starborn gallery" tickbox, off unless the player ticked it.
   */
  async share(companion: Companion, options: { showcase?: boolean } = {}): Promise<Outcome<ShareEntry>> {
    const built = buildShareCard(companion);
    if (!built.ok) return { ok: false, code: built.reason === "chart" ? "server_error" : built.reason };
    const showcase = options.showcase === true;
    const existing = this.entry(companion.id);
    try {
      if (existing) {
        await this.api.updateCard(existing.cardId, existing.ownerToken, { ...built.body, showcase });
        existing.shared = true;
        existing.chartVersion = built.body.chartVersion;
        existing.showcase = showcase;
        this.persist();
        return ok(existing);
      }
      const created = await this.api.createCard({ ...built.body, showcase });
      const entry: ShareEntry = { cardId: created.cardId, ownerToken: created.ownerToken, shared: true, chartVersion: built.body.chartVersion, circles: [], showcase };
      this.save.cards[companion.id] = entry;
      this.persist();
      return ok(entry);
    } catch (error) {
      return failed(error);
    }
  }

  isShowcased(companionId: string): boolean {
    return Boolean(this.entry(companionId)?.showcase);
  }

  /** Tick or untick "Show in the Starborn gallery" for a card that is already shared (Friends panel). */
  async setShowcase(companion: Companion, showcase: boolean): Promise<Outcome<boolean>> {
    const entry = this.entry(companion.id);
    if (!entry || !entry.shared) return { ok: false, code: "not_shared" };
    const built = buildShareCard(companion);
    if (!built.ok) return { ok: false, code: built.reason === "chart" ? "server_error" : built.reason };
    try {
      await this.api.updateCard(entry.cardId, entry.ownerToken, { ...built.body, showcase });
      entry.showcase = showcase;
      entry.chartVersion = built.body.chartVersion;
      this.persist();
      return ok(showcase);
    } catch (error) {
      return failed(error);
    }
  }

  /** Stop sharing. "delete" hard-deletes on the server (queued if offline); "keep" only stops updates. */
  async stop(companionId: string, mode: "delete" | "keep"): Promise<Outcome<"deleted" | "kept" | "queued">> {
    const entry = this.save.cards[companionId];
    if (!entry) return ok("deleted");
    if (mode === "keep") {
      entry.shared = false;
      this.persist();
      return ok("kept");
    }
    return this.deleteCard(companionId);
  }

  async deleteCard(companionId: string): Promise<Outcome<"deleted" | "queued">> {
    const entry = this.save.cards[companionId];
    if (!entry) return ok("deleted");
    try {
      await this.api.deleteCard(entry.cardId, entry.ownerToken);
    } catch (error) {
      if (isOffline(error)) {
        entry.shared = false;
        entry.pendingDelete = true;
        this.persist();
        return ok("queued");
      }
      if (!isGone(error)) return failed(error);
    }
    this.forgetCard(companionId);
    return ok("deleted");
  }

  private forgetCard(companionId: string): void {
    const entry = this.save.cards[companionId];
    delete this.save.cards[companionId];
    if (entry) {
      for (const circle of entry.circles) {
        const stillUsed = Object.values(this.save.cards).some((other) => other.circles.some((c) => c.circleId === circle.circleId));
        if (!stillUsed) {
          this.save.joinedCircles = this.save.joinedCircles.filter((c) => c.circleId !== circle.circleId);
          delete this.save.createdCircles[circle.circleId];
        }
      }
    }
    this.persist();
  }

  /** "Delete everything I've shared" (section 5.1a). Local companions are not touched. */
  async deleteEverything(): Promise<Outcome<"deleted" | "queued">> {
    const entries = Object.values(this.save.cards);
    if (entries.length === 0) {
      this.save = { ...this.save, cards: {}, createdCircles: {}, joinedCircles: [] };
      this.persist();
      return ok("deleted");
    }
    try {
      await this.api.deleteAll(entries.map((entry) => ({ cardId: entry.cardId, ownerToken: entry.ownerToken })));
    } catch (error) {
      if (isOffline(error)) {
        for (const entry of entries) {
          entry.shared = false;
          entry.pendingDelete = true;
        }
        this.persist();
        return ok("queued");
      }
      return failed(error);
    }
    // The local blocked list may be kept (section 2.4).
    this.save = { version: 1, cards: {}, createdCircles: {}, joinedCircles: [], blocked: this.save.blocked };
    this.persist();
    return ok("deleted");
  }

  /** Delete a card with a recovery code, for example after this browser's data was cleared. */
  async deleteWithRecovery(code: { cardId: string; ownerToken: string }): Promise<Outcome<"deleted" | "gone">> {
    try {
      const result = await this.api.deleteAll([code]);
      for (const [companionId, entry] of Object.entries(this.save.cards)) if (entry.cardId === code.cardId) this.forgetCard(companionId);
      return ok(result.cardsDeleted > 0 ? "deleted" : "gone");
    } catch (error) {
      return failed(error);
    }
  }

  /** On app open: retry queued deletes and refresh cards whose chart_version is behind (sharing on only). */
  async maintain(roster: readonly Companion[]): Promise<void> {
    for (const [companionId, entry] of Object.entries(this.save.cards)) {
      if (entry.pendingDelete) {
        try {
          await this.api.deleteCard(entry.cardId, entry.ownerToken);
          this.forgetCard(companionId);
        } catch (error) {
          if (isGone(error)) this.forgetCard(companionId);
        }
        continue;
      }
      if (entry.shared && entry.chartVersion < CHART_VERSION) {
        const companion = roster.find((c) => c.id === companionId);
        if (!companion) continue;
        const built = buildShareCard(companion);
        if (!built.ok) continue;
        try {
          await this.api.updateCard(entry.cardId, entry.ownerToken, built.body);
          entry.chartVersion = built.body.chartVersion;
          this.persist();
        } catch {
          // Try again next time the app opens.
        }
      }
    }
  }

  /** Let go of a shared companion: its shared card goes too (queued if offline). */
  async letGo(companionId: string): Promise<void> {
    if (this.save.cards[companionId]) await this.deleteCard(companionId);
  }

  async createCircle(companionId: string, rawName: string): Promise<Outcome<{ circleId: string; name: string; inviteCode: string }>> {
    const entry = this.entry(companionId);
    if (!entry || !entry.shared) return { ok: false, code: "not_shared" };
    const name = checkSharedName(rawName, CIRCLE_NAME_MAX);
    if (!name.ok) return { ok: false, code: name.reason === "too_long" ? "too_long" : name.reason === "blocked" ? "name_not_allowed" : "invalid_name" };
    try {
      const created = await this.api.createCircle(name.name, entry.cardId, entry.ownerToken);
      this.save.createdCircles[created.circleId] = { creatorToken: created.creatorToken, inviteCode: created.inviteCode };
      this.addCircle(entry, { circleId: created.circleId, name: name.name });
      return ok({ circleId: created.circleId, name: name.name, inviteCode: created.inviteCode });
    } catch (error) {
      return failed(error);
    }
  }

  async joinCircle(companionId: string, code: string): Promise<Outcome<{ circleId: string; name: string }>> {
    const entry = this.entry(companionId);
    if (!entry || !entry.shared) return { ok: false, code: "not_shared" };
    try {
      const joined = await this.api.joinCircle(code, entry.cardId, entry.ownerToken);
      this.addCircle(entry, joined);
      return ok(joined);
    } catch (error) {
      return failed(error);
    }
  }

  private addCircle(entry: ShareEntry, circle: { circleId: string; name: string }): void {
    if (!entry.circles.some((c) => c.circleId === circle.circleId)) entry.circles.push({ circleId: circle.circleId, name: circle.name });
    if (!this.save.joinedCircles.some((c) => c.circleId === circle.circleId)) this.save.joinedCircles.push({ circleId: circle.circleId, name: circle.name });
    this.persist();
  }

  private dropCircle(entry: ShareEntry, circleId: string): void {
    entry.circles = entry.circles.filter((c) => c.circleId !== circleId);
    this.save.joinedCircles = this.save.joinedCircles.filter((c) => c.circleId !== circleId);
    delete this.save.createdCircles[circleId];
    this.persist();
  }

  /** Friends' cards in a circle, with blocked cards left out. */
  async readCircle(companionId: string, circleId: string) {
    const entry = this.entry(companionId);
    if (!entry) return { ok: false, code: "not_shared" } as const;
    try {
      const view = await this.api.readCircle(circleId, entry.cardId, entry.ownerToken);
      return ok({ ...view, cards: view.cards.filter((card) => !this.save.blocked.includes(card.cardId)) });
    } catch (error) {
      if (isGone(error)) this.dropCircle(entry, circleId);
      return failed(error);
    }
  }

  /** The creator token if this device made the circle, otherwise this card's owner token (after a handover). */
  creatorAuth(companionId: string, circleId: string): Auth | null {
    const made = this.save.createdCircles[circleId];
    if (made) return { token: made.creatorToken };
    const entry = this.entry(companionId);
    return entry ? { token: entry.ownerToken, cardId: entry.cardId } : null;
  }

  inviteCode(circleId: string): string | null {
    return this.save.createdCircles[circleId]?.inviteCode ?? null;
  }

  /** Creator removes another member. The UI follows with the rotate-code prompt (PR #16 review). */
  async removeMember(companionId: string, circleId: string, targetCardId: string): Promise<Outcome<{ promptRotate: true }>> {
    const auth = this.creatorAuth(companionId, circleId);
    if (!auth) return { ok: false, code: "bad_token" };
    try {
      await this.api.removeMember(circleId, targetCardId, auth);
      return ok({ promptRotate: true });
    } catch (error) {
      return failed(error);
    }
  }

  async rotateCode(companionId: string, circleId: string): Promise<Outcome<{ inviteCode: string }>> {
    const auth = this.creatorAuth(companionId, circleId);
    if (!auth) return { ok: false, code: "bad_token" };
    try {
      const rotated = await this.api.rotateCode(circleId, auth);
      const made = this.save.createdCircles[circleId];
      if (made) {
        made.inviteCode = rotated.inviteCode;
        this.persist();
      } else {
        // After a handover this device holds no creator token, so the new code is kept in memory only.
        this.codes.set(circleId, rotated.inviteCode);
      }
      return ok(rotated);
    } catch (error) {
      return failed(error);
    }
  }

  private codes = new Map<string, string>();
  latestCode(circleId: string): string | null {
    return this.inviteCode(circleId) ?? this.codes.get(circleId) ?? null;
  }

  async transferCreator(companionId: string, circleId: string, toCardId: string): Promise<Outcome> {
    const auth = this.creatorAuth(companionId, circleId);
    if (!auth) return { ok: false, code: "bad_token" };
    try {
      await this.api.transferCreator(circleId, toCardId, auth);
      delete this.save.createdCircles[circleId];
      this.codes.delete(circleId);
      this.persist();
      return ok(undefined);
    } catch (error) {
      return failed(error);
    }
  }

  async leaveCircle(companionId: string, circleId: string): Promise<Outcome> {
    const entry = this.entry(companionId);
    if (!entry) return { ok: false, code: "not_shared" };
    try {
      await this.api.leaveCircle(circleId, entry.cardId, entry.ownerToken);
    } catch (error) {
      if (!isGone(error)) return failed(error);
    }
    this.dropCircle(entry, circleId);
    return ok(undefined);
  }

  async deleteCircle(companionId: string, circleId: string): Promise<Outcome> {
    const auth = this.creatorAuth(companionId, circleId);
    const entry = this.entry(companionId);
    if (!auth || !entry) return { ok: false, code: "bad_token" };
    try {
      await this.api.deleteCircle(circleId, auth);
    } catch (error) {
      if (!isGone(error)) return failed(error);
    }
    this.dropCircle(entry, circleId);
    return ok(undefined);
  }

  /** Block is local and immediate: nothing is sent and nobody is told. */
  block(cardId: string): void {
    if (!this.save.blocked.includes(cardId)) this.save.blocked.push(cardId);
    this.persist();
  }

  unblock(cardId: string): void {
    this.save.blocked = this.save.blocked.filter((id) => id !== cardId);
    this.persist();
  }
}

/** Companion-only friend gossip, generated locally from whole-degree positions (section 5.4). */
export function friendGossip(companionId: string, natal: NatalChart, friends: readonly FriendCard[], date: string, blocked: readonly string[]): string[] {
  const lines: string[] = [];
  for (const friend of friends) {
    if (blocked.includes(friend.cardId)) continue;
    if (!gossipDay(companionId, friend.cardId, date)) continue;
    const tags = synastryTags(natal, natalFromPositions(friend.chartPositions));
    if (tags.length === 0) continue;
    const tag = tags[0];
    lines.push(gossipLine(tag, companionId, date, friend.name));
  }
  return lines;
}
