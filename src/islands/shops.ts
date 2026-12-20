/**
 * The four shops of Jojo's Bazaar, from Ruby's Island Shop & Shopkeeper Bible (19/12/2026), lines updated from the Shop & Economy Bible v2.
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
    welcome: "Step right up! Got sixteen star-shards burning a hole in your pocket? Every Zodiac coin here unlocks a piece of the archipelago.",
    idle: "Hear that ring? Pure island brass. You can tell a coin's age just by the song it sings when you flip it.",
    purchase: "Magnificent choice! Slot that into your room case, and don't forget to show Scout and Sage what you've minted.",
    quest: "Complete any elemental trio of coins and come straight back. I'll attune your Starling's room to the sky!",
  },
  seeds: {
    name: "Vines by Sage",
    keeper: "Sage",
    sign: "Weathered cedar planks wrapped in trailing vines and blossoms.",
    welcome: "Welcome in, mind the hanging ferns! Whether you're trading a few star-shards for herbs or bringing a new island coin, I've got seeds ready.",
    idle: "Plants don't rush the seasons, and neither should we. Give a sprout good soil and a little patience, and it'll reward you.",
    purchase: "Tuck those into warm soil before sunset, and give them a gentle misting under tonight's sky.",
    quest: "Bring me the Prosperity Gardens coin from Penny Lane, and I'll share my prized ladybug clover cuttings with you.",
  },
  postcards: {
    name: "Send it with Scout",
    keeper: "Scout",
    sign: "Sun-bleached driftwood with a crimson wax seal and a compass rose.",
    welcome: "Got news from across the water, or a shiny new coin to chart a portal? Pick a postcard or flash your coin, and we'll catch the tide!",
    idle: "Just sorted three bags from the outer atolls! Nothing beats the smell of fresh ink and sea air first thing in the morning.",
    purchase: "Stamped, sealed, and ready for dispatch! Your message will reach your friend's room before high tide.",
    quest: "Some shores are open now, and more lie past the mist. Mint their coins at The Mint and I'll open the portal routes!",
  },
  stall: {
    name: "Tidepool Trade",
    keeper: "Pearl",
    sign: "Sea-worn teal and driftwood planks with shells and barnacles.",
    welcome: "Pull up a crate! Got shells to trade for star-shards, or a fresh Zodiac coin to unlock my custom robes? Let's make a deal.",
    idle: "One islander's driftwood is another collector's centrepiece. Everything has value if you know where to look.",
    purchase: "Pleasure doing business with you! That's a fair trade in any harbour.",
    quest: "Bring me the Silverfin Lagoon coin from Penny Lane, and I'll stitch a pearl-trimmed robe fit for a tidal monarch.",
  },
};

/** Welcome on a shop's first visit of the day, then the idle chatter. */
export function keeperLine(shop: Shop, visited: boolean): string {
  return visited ? shop.idle : shop.welcome;
}

export const SHOP_COPY: readonly string[] = Object.values(SHOPS).flatMap((shop) => [shop.name, shop.keeper, shop.sign, shop.welcome, shop.idle, shop.purchase, shop.quest]);
