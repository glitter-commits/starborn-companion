import catalogue from "./stellaCatalogue.json";

/** Shared stable IDs copied from draft PR #194. Head geometry is not shipped on the web. */
export const stellaCatalogue = catalogue;

export function headsForSign(sign: number) {
  if (!Number.isInteger(sign) || sign < 0 || sign >= 12) return [];
  return catalogue.heads.slice(sign * 4, sign * 4 + 4);
}

/** Separate slots: selecting a head must not change the robe or charm. */
export function defaultStellaLook(sun: number, moon: number, rising: number | null) {
  return {
    head: headsForSign(moon)[0]?.VariantID ?? null,
    robe: catalogue.robes[sun]?.sign ?? null,
    charm: rising === null ? null : catalogue.charms.find(row => row.CharmID === rising + ".0")?.CharmID ?? null,
  };
}
