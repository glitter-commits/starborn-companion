/**
 * Word codes for "Save my Starling". Four friendly words from this list (256 words, so about four billion codes).
 * Words are short, everyday and easy to spell, all lower case, no two alike, and none is a homophone of another.
 * Never reorder or edit this list once released: an old code must keep meaning the same thing.
 */
export const BACKUP_WORDS: readonly string[] = [
  "acorn", "amber", "anchor", "apple", "apron", "arrow", "aspen", "attic",
  "badge", "bagel", "bamboo", "banjo", "barley", "basil", "beach", "beacon",
  "berry", "biscuit", "blanket", "blossom", "bonnet", "branch", "breeze", "brook",
  "bubble", "bucket", "bumble", "bunny", "butter", "button", "cabin", "cactus",
  "camel", "candle", "canoe", "canyon", "carrot", "castle", "cedar", "cherry",
  "cinder", "circle", "clover", "cobalt", "cocoa", "comet", "compass", "copper",
  "coral", "cosmos", "cotton", "cookie", "crayon", "cricket", "crown", "crystal",
  "cupcake", "daisy", "dancer", "dandelion", "dawn", "desert", "dewdrop", "dolphin",
  "donut", "dragon", "dream", "drum", "dune", "eagle", "ember", "emerald",
  "falcon", "feather", "fern", "ferry", "fiddle", "firefly", "flame", "flute",
  "forest", "fossil", "fountain", "fox", "freckle", "frost", "galaxy", "garden",
  "garnet", "gecko", "ginger", "glacier", "glitter", "glow", "goblet", "gravel",
  "guitar", "hammock", "harbor", "harp", "hazel", "hedge", "heron", "hickory",
  "honey", "horizon", "iceberg", "igloo", "indigo", "island", "ivy", "jacket",
  "jasmine", "jelly", "jigsaw", "jungle", "kayak", "kettle", "kitten", "kiwi",
  "koala", "ladder", "lagoon", "lantern", "lemon", "lily", "lime", "llama",
  "lotus", "lucky", "magnet", "mango", "maple", "marble", "meadow", "melody",
  "meteor", "mint", "mitten", "moon", "mossy", "muffin", "nebula", "nectar",
  "noodle", "nutmeg", "oasis", "ocean", "olive", "onyx", "opal", "orbit",
  "orchid", "otter", "owl", "paddle", "panda", "pansy", "parrot", "peach",
  "pebble", "pepper", "petal", "piano", "pickle", "pillow", "pine", "pirate",
  "pixel", "planet", "plum", "pocket", "polar", "pond", "poppy", "puddle",
  "puffin", "pumpkin", "quartz", "quill", "rabbit", "radish", "rainbow", "raven",
  "ribbon", "river", "robin", "rocket", "rose", "rustle", "saddle", "saffron",
  "sailor", "salmon", "sapphire", "satin", "scarf", "seashell", "shadow", "sierra",
  "silver", "sketch", "sleepy", "slipper", "snowy", "socks", "sparkle", "sparrow",
  "spice", "spiral", "spruce", "squirrel", "starfish", "stardust", "stone", "storm",
  "sugar", "summer", "sunny", "swan", "sweater", "teapot", "thistle", "thunder",
  "tiger", "toffee", "topaz", "tulip", "tundra", "turtle", "twig", "twinkle",
  "umbrella", "unicorn", "valley", "velvet", "violet", "volcano", "waffle", "walnut",
  "walrus", "wander", "willow", "window", "winter", "wish", "wizard", "wombat",
  "yarn", "yellow", "yogurt", "zebra", "zephyr", "zigzag", "zinnia", "zucchini",
];

export const CODE_WORDS = 4;

/** A new random code, four words joined by single spaces. */
export function makeCode(fill: (bytes: Uint8Array<ArrayBuffer>) => void = (b) => crypto.getRandomValues(b)): string {
  const bytes = new Uint8Array(CODE_WORDS);
  fill(bytes);
  return [...bytes].map((byte) => BACKUP_WORDS[byte]).join(" ");
}

/**
 * Tidy what the player typed: any case, extra spaces, dashes, commas or full stops between words all work.
 * Returns the tidy code, or null when it is not four words from the list.
 */
export function normaliseCode(typed: string): string | null {
  const words = typed.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  if (words.length !== CODE_WORDS) return null;
  if (!words.every((word) => BACKUP_WORDS.includes(word))) return null;
  return words.join(" ");
}

/** Words typed that are not on the list, so the form can say which one to check. */
export function unknownWords(typed: string): string[] {
  return typed.toLowerCase().split(/[^a-z]+/).filter((word) => word && !BACKUP_WORDS.includes(word));
}
