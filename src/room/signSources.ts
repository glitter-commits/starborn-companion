/**
 * Which of a Starling's Big Three signs dresses each part of the painted Starling.
 * By default the head wears the Moon sign and the body wears the Sun sign. The Colours picker can switch either part
 * to Sun, Moon or Rising. Tiny and free of art data on purpose: avatarStore.ts (main bundle) imports this.
 */
export type SignSource = "sun" | "moon" | "rising";
export const SIGN_SOURCES: readonly SignSource[] = ["sun", "moon", "rising"];
export const DEFAULT_HEAD_SOURCE: SignSource = "moon";
export const DEFAULT_BODY_SOURCE: SignSource = "sun";

export function isSignSource(value: unknown): value is SignSource {
  return value === "sun" || value === "moon" || value === "rising";
}

/** The three signs (0 Aries .. 11 Pisces) plus whether the Rising sign can be trusted. */
export type SourceLook = {
  sun: number;
  moon: number;
  rising: number;
  /** False when the birth time is not known, so there is no real Rising sign. Missing means known. */
  risingKnown?: boolean;
  headSource?: SignSource;
  bodySource?: SignSource;
};

/** A Rising sign is only on offer when it was worked out from a real birth time. */
export function risingAvailable(look: Pick<SourceLook, "rising" | "risingKnown">): boolean {
  return look.risingKnown !== false && Number.isFinite(look.rising);
}

function pick(look: SourceLook, source: SignSource | undefined, fallback: SignSource): number {
  const wanted = isSignSource(source) ? source : fallback;
  const use = wanted === "rising" && !risingAvailable(look) ? fallback : wanted;
  return look[use];
}

/**
 * The source a part actually wears. A Rising pick with no known Rising falls back to the part's default (Moon head, Sun body),
 * so a picker shows the fallback as chosen and never marks the unavailable Rising option as pressed.
 */
export function effectiveSource(look: Pick<SourceLook, "rising" | "risingKnown">, source: SignSource | undefined, part: "head" | "body"): SignSource {
  const fallback = part === "head" ? DEFAULT_HEAD_SOURCE : DEFAULT_BODY_SOURCE;
  const wanted = isSignSource(source) ? source : fallback;
  return wanted === "rising" && !risingAvailable(look) ? fallback : wanted;
}

/** The sign whose painted head this Starling wears. Rising with no known Rising falls back to the Moon. */
export function headSignOf(look: SourceLook): number {
  return pick(look, look.headSource, DEFAULT_HEAD_SOURCE);
}

/** The sign whose painted outfit this Starling wears. Rising with no known Rising falls back to the Sun. */
export function bodySignOf(look: SourceLook): number {
  return pick(look, look.bodySource, DEFAULT_BODY_SOURCE);
}
