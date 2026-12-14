import type { ElementName } from "../format";
import { elementOfSign } from "./bigThreeAvatar";
import { SHADE_ROLE } from "./roomCopy";
import { bodySignOf, headSignOf, type SourceLook } from "./signSources";

/** One row of shade swatches: an element, and the parts of the Starling that wear it (for example "Body + Head crest and scarf"). */
export type ShadeGroup = { element: ElementName; roles: string[] };

/**
 * The shade rows to offer for a look. They follow the signs the Starling is actually dressed in: the body row uses the
 * element of the chosen Body sign, and the head row uses the element of the chosen Head sign (Sun, Moon or Rising),
 * never the Sun and Moon by default. Parts that share an element share one row.
 */
export function shadeGroupsFor(look: SourceLook): ShadeGroup[] {
  const parts: { role: string; sign: number }[] = [
    { role: SHADE_ROLE.sun, sign: bodySignOf(look) },
    { role: SHADE_ROLE.moon, sign: headSignOf(look) },
  ];
  const groups = new Map<ElementName, string[]>();
  for (const { role, sign } of parts) {
    const element = elementOfSign(sign);
    groups.set(element, [...(groups.get(element) ?? []), role]);
  }
  return [...groups].map(([element, roles]) => ({ element, roles }));
}
