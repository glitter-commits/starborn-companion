/**
 * The four shops of Jojo's Bazaar, from Ruby's Island Shop & Shopkeeper Bible (19/12/2026).
 * Each Bazaar tab is one shop with its keeper, sign and lines.
 */
export type ShopId = "keepsakes" | "seeds" | "postcards" | "stall";
export type Shop = {
  name: string;
  keeper: string;
  sign: string;
  welcome: string;
  idle: string;
  purchase: string;
  quest: string;
};

export const SHOPS: Record<ShopId, Shop> = {
  keepsakes: {
    name: "The Mint",
    keeper: "Penny Lane",
    sign: "Carved mahogany, brass trim and a gold-leaf star-coin.",
    welcome: "Step right up! Every coin here has a story, and a shiny edge to prove it. Looking to add a rare piece to your collection today?",
    idle: "Hear that ring? Pure island brass. You can tell a coin's age just by the song it sings when you flip it.",
    purchase: "Magnificent choice! Keep it polished, and it'll outshine every other piece in your folio.",
    quest: "I'm missing one Zodiac mint from the northern cove. Spot a glint in the tidepools? Bring it straight to me!",
  },
  seeds: {
    name: "Vines by Sage",
    keeper: "Sage",
    sign: "Weathered cedar planks wrapped in trailing vines and blossoms.",
    welcome: "Welcome in, mind the hanging ferns! Whether you're after sturdy roots or rare island blooms, I've got just the seeds to help your garden thrive.",
    idle: "Plants don't rush the seasons, and neither should we. Give a sprout good soil and a little patience, and it'll reward you.",
    purchase: "Tuck those into warm soil before sunset, and give them a gentle misting in the morning.",
    quest: "My cliffside moonpetals haven't dropped seeds this season. Could you check if the coastal breeze carried any up the ridge?",
  },
  postcards: {
    name: "Send it with Scout",
    keeper: "Scout",
    sign: "Sun-bleached driftwood with a crimson wax seal and a compass rose.",
    welcome: "Got news from across the water, or ready to send some? Pick a postcard, stamp it up, and I'll make sure it catches the very next tide!",
    idle: "Just sorted three bags from the outer atolls! Nothing beats the smell of fresh ink and sea air first thing in the morning.",
    purchase: "Stamped, sealed, and ready for dispatch! Your message will be across the bay before high tide.",
    quest: "A gust blew an unaddressed postcard right out of my satchel near the pier. Help me track down who it belongs to?",
  },
  stall: {
    name: "Tidepool Trade",
    keeper: "Pearl",
    sign: "Sea-worn teal and driftwood planks with shells and barnacles.",
    welcome: "Pull up a crate and take a look around! You never know what the tide washes in. If you've got something to swap, I'm always ready to deal.",
    idle: "One islander's driftwood is another collector's centrepiece. Everything has value if you know where to look.",
    purchase: "Pleasure doing business with you! That's a fair trade in any harbour.",
    quest: "Low tide exposed a barnacle-covered lockbox on the south reef, and I need a sturdy pair of hands to help haul it up.",
  },
};

/** Welcome on a shop's first visit of the day, then the idle chatter. */
export function keeperLine(shop: Shop, visited: boolean): string {
  return visited ? shop.idle : shop.welcome;
}

export const SHOP_COPY: readonly string[] = Object.values(SHOPS).flatMap((shop) => [shop.name, shop.keeper, shop.sign, shop.welcome, shop.idle, shop.purchase, shop.quest]);
