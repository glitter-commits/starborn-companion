/** Dark-goth sanctuary rooms. Filenames stay here so the heavy GLBs are named only by the lazy viewer chunk. */

export type SanctuaryRoomId = "greenhouse" | "gothic" | "reading";

export type SanctuaryRoom = {
  id: SanctuaryRoomId;
  title: string;
  blurb: string;
  file: string;
  url: string;
  /** Libraries are large: fetch the GLB when the player steps in, never before. */
  heavy: boolean;
};

export const SANCTUARY_ROOMS: readonly SanctuaryRoom[] = [
  {
    id: "greenhouse",
    title: "Greenhouse Conservatory",
    blurb: "Glass, ferns and a dark garden path under the night roof.",
    file: "models/sanctuary/greenhouse_park.glb",
    url: "models/sanctuary/greenhouse_park.glb",
    heavy: false,
  },
  {
    id: "gothic",
    title: "Goth Astro Library",
    blurb: "Vaulted shelves and a quiet room for star charts.",
    file: "models/sanctuary/gothic_library.glb",
    url: "models/sanctuary/gothic_library.glb",
    heavy: true,
  },
  {
    id: "reading",
    title: "Astrology Reading Library",
    blurb: "A lamp-lit room for long notes and slow reading.",
    file: "models/sanctuary/library.glb",
    url: "models/sanctuary/library.glb",
    heavy: true,
  },
];

export function roomById(id: string): SanctuaryRoom | undefined {
  return SANCTUARY_ROOMS.find((room) => room.id === id);
}

export function roomUrl(room: SanctuaryRoom): string {
  return room.url;
}

/** Missing assets fall back before making a network request. */
export function sanctuaryAvailable(room: SanctuaryRoom, available: readonly string[]): boolean {
  return available.includes(room.file);
}
