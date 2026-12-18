/**
 * Client for the live Phase 4A API (/api/v1). JSON only. No request is made unless a
 * player has turned sharing on, joined a circle, or used a recovery code.
 * On the website the path is same-origin. The installed app prefixes the live site.
 */
import { apiUrl } from "../apiBase";
import type { ChartPositions } from "./chartCard";
import type { CardBody } from "./shareCard";

/** "Show in the Starborn gallery": off unless the player ticks it. Left out, the server keeps the current choice. */
export type CardUpload = CardBody & { showcase?: boolean };

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export class ShareApiError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}

export type Auth = { token: string; cardId?: string };

export type FriendCard = {
  cardId: string;
  name: string;
  signs: Record<string, string>;
  chartPositions: ChartPositions;
  chartVersion: number;
  birthPlace: { label: string; lat: number; lon: number };
  hatchedOn: string;
};

export type CircleView = {
  circle: { circleId: string; name: string; creatorCardId: string | null; size: number; maxSize: number };
  cards: FriendCard[];
};

export class ShareApi {
  constructor(private readonly fetchImpl: FetchLike, private readonly base = apiUrl("/api/v1")) {}

  private async request<T>(method: string, path: string, auth?: Auth, body?: unknown): Promise<T> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (auth) {
      headers.Authorization = "Bearer " + auth.token;
      if (auth.cardId) headers["X-Card-Id"] = auth.cardId;
    }
    let response: Response;
    try {
      response = await this.fetchImpl(this.base + path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        credentials: "same-origin",
        cache: "no-store",
      });
    } catch {
      throw new ShareApiError(0, "offline");
    }
    if (response.status === 204) return undefined as T;
    let data: unknown = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    if (!response.ok) {
      const code = data && typeof (data as { error?: unknown }).error === "string" ? (data as { error: string }).error : "server_error";
      throw new ShareApiError(response.status, code);
    }
    return data as T;
  }

  /** A card upload: the seven-field basic card, plus the optional gallery tickbox. */
  createCard(body: CardUpload) {
    return this.request<{ cardId: string; ownerToken: string }>("POST", "/cards", undefined, body);
  }
  updateCard(cardId: string, ownerToken: string, body: CardUpload) {
    return this.request<{ cardId: string; chartVersion: number }>("PUT", "/cards/" + cardId, { token: ownerToken }, body);
  }
  deleteCard(cardId: string, ownerToken: string) {
    return this.request<void>("DELETE", "/cards/" + cardId, { token: ownerToken });
  }
  deleteAll(cards: { cardId: string; ownerToken: string }[]) {
    return this.request<{ cardsDeleted: number; circlesHandedOver: number; circlesDeleted: number }>("POST", "/cards/delete-all", undefined, { cards });
  }
  createCircle(name: string, cardId: string, ownerToken: string) {
    return this.request<{ circleId: string; inviteCode: string; creatorToken: string }>("POST", "/circles", { token: ownerToken }, { name, cardId });
  }
  joinCircle(code: string, cardId: string, ownerToken: string) {
    return this.request<{ circleId: string; name: string }>("POST", "/circles/join", { token: ownerToken }, { code, cardId });
  }
  readCircle(circleId: string, cardId: string, ownerToken: string) {
    return this.request<CircleView>("GET", "/circles/" + circleId + "/cards", { token: ownerToken, cardId });
  }
  /** Leave with this card's own owner token. */
  leaveCircle(circleId: string, cardId: string, ownerToken: string) {
    return this.request<void>("DELETE", "/circles/" + circleId + "/members/" + cardId, { token: ownerToken });
  }
  /** Creator removes another member. */
  removeMember(circleId: string, targetCardId: string, creator: Auth) {
    return this.request<void>("DELETE", "/circles/" + circleId + "/members/" + targetCardId, creator);
  }
  rotateCode(circleId: string, creator: Auth) {
    return this.request<{ inviteCode: string }>("POST", "/circles/" + circleId + "/rotate-code", creator);
  }
  transferCreator(circleId: string, toCardId: string, creator: Auth) {
    return this.request<{ circleId: string; creatorCardId: string }>("POST", "/circles/" + circleId + "/transfer-creator", creator, { cardId: toCardId });
  }
  deleteCircle(circleId: string, creator: Auth) {
    return this.request<void>("DELETE", "/circles/" + circleId, creator);
  }
}
