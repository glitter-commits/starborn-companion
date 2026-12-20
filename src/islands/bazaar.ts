import { islandFor } from "./islandConfig";
import { keepsakeArtUrl } from "./keepsakeArt";
import { CROPS, type CropId, type GardenSave } from "./garden";
import type { BazaarSale, BazaarSave } from "./bazaarStore";
import type { CampSave } from "./camp";
import type { CoveSave } from "./cove";
import { GEMS, type GemSave } from "./gems";

export type BazaarCategory = "keepsakes" | "seeds" | "postcards" | "curios";
export type BazaarProduct = {
  id: string;
  name: string;
  category: BazaarCategory;
  price: number;
  description: string;
  image: string | null;
  cropId?: CropId;
  repeatable: boolean;
  /** Island coins needed first (any of them), and how many. From the Shop & Economy Bible v2. */
  requires?: { tokens: readonly string[]; count: number; label: string };
  /** Needs the coin of this Starling's own Sun or Rising sign (Celestial Transit Charm, Luminous Rising Pin). */
  natal?: "sun" | "rising";
  /** Retired from the shelves in v2; kept so earlier purchases still resolve. */
  retired?: boolean;
};

/** Each Gemini keepsake's own line and price. A keepsake missing here falls back to the plain line. */
const KEEPSAKE_DETAILS: Record<string, { price: number; description: string }> = {
  "gemini-ladybug-coin": { price: 12, description: "Pressed in the east village. Traders flip it to settle a friendly argument, and it always lands spots up." },
  "gemini-palm-tree-coin": { price: 16, description: "Minted in the west village, where the bridges meet the beach. Hold it to your ear and you will swear you hear the tide." },
};

const gemini = islandFor("gemini");
const keepsakes: BazaarProduct[] = gemini.keepsakes.map((item) => ({
  id: item.id,
  name: item.name,
  category: "keepsakes",
  price: KEEPSAKE_DETAILS[item.id]?.price ?? 14,
  description: KEEPSAKE_DETAILS[item.id]?.description ?? "A hand-finished keepsake from Jojo's twin villages.",
  image: keepsakeArtUrl(item.id, "art/keepsakes/"),
  repeatable: false,
  // The twelve island coins replaced these at The Mint. Old purchases still show in the Inventory.
  retired: true,
}));

/** The twelve island coins, one per zodiac shore, from Ruby's collectible token sheet. */
export const islandCoins: BazaarProduct[] = ([
  ["aries", "Mount Basquiat", 10, "Still warm from the volcano. Tuck it in a pocket on a cold night."],
  ["taurus", "Prosperity Gardens", 9, "A ladybug coin from the garden beds, said to bring a good harvest."],
  ["gemini", "Jojo's Bazaar", 8, "Two paper lanterns, one for each village. Swapped between friends at the bridge."],
  ["cancer", "Cherry Cove", 11, "Cherry blossom under a crescent Moon, pressed where the petals meet the jetty."],
  ["leo", "Castle Freyjania", 14, "A crowned sun in gold. It catches the light even indoors."],
  ["virgo", "Karri Tall Timbers", 10, "A karri sapling and an acorn, for the patient makers of the woodland workshop."],
  ["libra", "Diemond Valley", 13, "Rose-quartz spires that shimmer pink when you tilt it."],
  ["scorpio", "Blackwood Abyss", 15, "Amethyst under a dark Moon. Collectors keep it face down until midnight."],
  ["sagittarius", "Sienna's Comet", 12, "A comet streaking past the observatory, minted for wanderers."],
  ["capricorn", "Waratah Summit", 13, "A scarlet waratah that blooms in the snow beneath the tower."],
  ["aquarius", "Nova Atoll", 11, "A palm under a neon sun, struck in the glass city on the tide."],
  ["pisces", "Silverfin Lagoon", 14, "An opal shell with a pearl inside. Hold it still and hear the lagoon."],
] as const).map(([sign, island, , description]) => ({
  id: "token-" + sign, name: island + " coin", description, category: "keepsakes" as const, price: 16,
  image: "art/coins/token-" + sign + ".webp", repeatable: false,
}));

/** Seed packets cost more for the slower, showier crops. */
const SEED_PRICES: Partial<Record<CropId, number>> = { cabbage: 2, carrot: 3, wheat: 3, tomato: 4, pumpkin: 5 };

const seeds: BazaarProduct[] = CROPS.map((crop) => ({
  id: `seed-${crop.id}`,
  name: `${crop.name} seed packet`,
  category: "seeds",
  price: SEED_PRICES[crop.id] ?? 3,
  description: `One packet for planting ${crop.name} in Prosperity Gardens.`,
  image: crop.produceIcon,
  cropId: crop.id,
  repeatable: true,
}));

export const postcardSheet = "art/islands/postcards.webp";
export const postcards: BazaarProduct[] = [
  ["aries", "Mount Basquiat", "A ribbon of lava lights the way home."],
  ["taurus", "Prosperity Gardens", "The cottage keeps watch over rows of seedlings."],
  ["gemini", "Jojo's Bazaar", "Meet me on the bridge when the lanterns come on."],
  ["cancer", "Cherry Cove", "Moonlight catches the petals along the jetty."],
  ["leo", "Castle Freyjania", "The golden domes glow long after sunset."],
  ["virgo", "Karri Tall Timbers", "Follow the creek to a cabin in the canopy."],
  ["libra", "Diemond Valley", "Pink spires shimmer in twin pools."],
  ["scorpio", "Blackwood Abyss", "A raven guards the last archway."],
  ["sagittarius", "Sienna's Comet", "A bright visitor streaks past the observatory."],
  ["capricorn", "Waratah Summit", "Scarlet flowers brave the snow beneath the tower."],
  ["aquarius", "Nova Atoll", "A glass city floats on turquoise tides."],
  ["pisces", "Silverfin Lagoon", "A pearl rests in the hush beneath the waves."],
].map(([sign, name, description]) => ({
  id: "postcard-" + sign, name: name + " postcard", description,
  category: "postcards", price: 2, image: postcardSheet, repeatable: false,
}));


const letters=[
  "My marshmallow caught fire. I called it a tiny volcano and ate it anyway.",
  "Sage left a warm tomato on the windowsill for you. It smells like sunshine.",
  "I counted the lanterns twice. There’s one extra on the bridge tonight.",
  "I held a shell to my ear on the jetty. I could hear you laughing.",
  "The palace cat has taken the throne again. Nobody dares move her.",
  "I put a fern between these pages. Open them slowly.",
  "Two reflections waved back at me in the pools. I only waved once.",
  "A raven carried my stamp away. Let me know if this arrives.",
  "I missed the comet writing to you. The telescope keeper says it’ll come round again.",
  "We found a waratah poking through the snow. I drew it on my mitten.",
  "The ferry has a glass floor. A little blue light followed me all the way home.",
  "A jellyfish lit my way to the lagoon. I almost forgot to come up for air.",
];
export function scoutLetter(id:string):string {
  return letters[postcards.findIndex(card=>card.id===id)]??"";
}

const TOKENS = islandCoins.map((coin) => coin.id);
const token = (sign: string) => "token-" + sign;

/** Wares from the v1 Bible, off the shelves since v2. Kept so earlier purchases and receipts still resolve. */
const retiredWares: BazaarProduct[] = ([
  ["mint-sunburst-penny", "Sunburst Copper Penny", "keepsakes", 6], ["mint-zodiac-token", "Zodiac Star-Token", "keepsakes", 18],
  ["mint-galleon-doubloon", "Sunken Galleon Doubloon", "keepsakes", 30], ["mint-velvet-folio", "Velvet Coin Folio", "keepsakes", 20],
  ["sage-star-ivy", "Trailing Star-Ivy Seeds", "seeds", 4], ["sage-moonpetal", "Moonpetal Blossom Seeds", "seeds", 6],
  ["sage-sun-berry", "Sun-Berry Sprout Pack", "seeds", 7], ["scout-scenic-card", "Zodiac Island Scenic Card", "postcards", 4],
  ["scout-wax-seal-kit", "Crimson Wax & Seal Kit", "postcards", 8], ["scout-air-mail-stamp", "Tide-Runner Air-Mail Stamp", "postcards", 2],
  ["scout-postcard-binder", "Wayfarer's Postcard Binder", "postcards", 12], ["pearl-conch-shell", "Iridescent Conch Shell", "curios", 10],
  ["pearl-sea-glass", "Tumbled Sea-Glass Bundle", "curios", 5], ["pearl-driftwood-charm", "Carved Driftwood Charm", "curios", 7],
] as const).map(([id, name, category, price]) => ({ id, name, category, price, description: "", image: null, repeatable: false, retired: true }));

/** The shopkeepers' own wares, from the Shop & Economy Bible v2 (19/12/2026). Some need an island coin from The Mint first. */
const shopWares: BazaarProduct[] = [
  { id: "mint-coin-case", name: "12-Slot Wall Coin Case", category: "keepsakes", price: 10, description: "A velvet-lined walnut frame for your Starling's room wall, to show off the island coins you collect.", requires: { tokens: TOKENS, count: 1, label: "any island coin" } },
  { id: "mint-transit-charm", name: "Celestial Transit Charm", category: "keepsakes", price: 12, description: "A glowing star-medallion tuned to your Starling's birth chart. Every daily goal reward earns 1 extra star-shard.", natal: "sun" },
  { id: "sage-coastal-herbs", name: "Coastal Herb & Ivy Mix", category: "seeds", price: 4, description: "Starter trailing vines and fragrant rosemary pots that thrive on any Starling windowsill." },
  { id: "sage-sakura-bonsai", name: "Cherry Cove Sakura Bonsai", category: "seeds", price: 8, description: "A miniature pink blossom tree from Cherry Cove that sheds soft petals in your Starling's room.", requires: { tokens: [token("cancer")], count: 1, label: "the Cherry Cove coin" } },
  { id: "sage-mini-palm", name: "Nova Atoll Mini-Palm", category: "seeds", price: 8, description: "A breezy tropical palm sapling from the glass city on the tide.", requires: { tokens: [token("aquarius")], count: 1, label: "the Nova Atoll coin" } },
  { id: "sage-waratah-karri", name: "Waratah & Karri Planter", category: "seeds", price: 10, description: "Crimson waratah blooms and tall-timber ferns in handcrafted terracotta pots.", requires: { tokens: [token("virgo"), token("capricorn")], count: 1, label: "the Karri Tall Timbers or Waratah Summit coin" } },
  { id: "scout-gift-stamp", name: "Friend Gift Parcel Stamp", category: "postcards", price: 5, description: "Priority gull-wing postage that lets you bring a room souvenir when visiting a friend's room." },
  { id: "scout-postmark-album", name: "Wayfarer's Postmark Album", category: "postcards", price: 9, description: "A keepsake binder for every postcard you send and receive, alongside your archipelago travel log.", requires: { tokens: TOKENS, count: 3, label: "3 island coins" } },
  { id: "pearl-mystery-crate", name: "Mystery Tidepool Crate", category: "curios", price: 10, description: "A sealed driftwood crate holding a random piece of painted room furniture, a rug or wall art. Twelve finds to collect.", repeatable: true },
  { id: "pearl-zodiac-robe", name: "Zodiac Starling Robe", category: "curios", price: 12, description: "A custom embroidered robe and hairstyle themed after an island coin in your collection.", requires: { tokens: TOKENS, count: 1, label: "any island coin" } },
  { id: "pearl-rising-pin", name: "Luminous Rising Pin", category: "curios", price: 8, description: "A pin of Silverfin Lagoon mother-of-pearl for your Starling's Rising sign. Its charm takes on a pearly glow.", natal: "rising" },
].map((ware) => ({ image: null, repeatable: false, ...ware }) as BazaarProduct);

/** This Starling's Sun and Rising signs, 0 Aries to 11 Pisces. */
export type NatalSigns = { sun: number; rising: number };

/** What a ware needs first, in words, or "" when it needs nothing. */
export function needLabel(product: BazaarProduct, natal?: NatalSigns): string {
  if (product.requires) return product.requires.label;
  if (!product.natal) return "";
  const coin = natal ? islandCoins[natal[product.natal]] : undefined;
  const which = product.natal === "sun" ? "Sun" : "Rising";
  return coin ? "the " + coin.name + " (your Starling's " + which + " sign)" : "your Starling's " + which + " sign coin";
}

/** Whether a ware's coin requirement is met. Wares with no requirement are always open. */
export function isUnlocked(save: BazaarSave, product: BazaarProduct, natal?: NatalSigns): boolean {
  const owned = new Set(save.purchases.map((purchase) => purchase.productId));
  if (product.natal) {
    const coin = natal ? islandCoins[natal[product.natal]] : undefined;
    return !!coin && owned.has(coin.id);
  }
  const need = product.requires;
  if (!need) return true;
  return need.tokens.filter((id) => owned.has(id)).length >= need.count;
}

/** Tabs are labelled with each shop's name (see shops.ts); curios show in the stall tab. */
export const BAZAAR_CATEGORIES: readonly { id: Exclude<BazaarCategory, "curios">; label: string }[] = [
  { id: "keepsakes", label: "The Mint" },
  { id: "seeds", label: "Vines by Sage" },
  { id: "postcards", label: "Send it with Scout" },
];

export const BAZAAR_PRODUCTS: readonly BazaarProduct[] = [...keepsakes, ...islandCoins, ...seeds, ...postcards, ...shopWares, ...retiredWares];

export function productFor(id: string): BazaarProduct | undefined {
  return BAZAAR_PRODUCTS.find((product) => product.id === id);
}

export function isProductOwned(save: BazaarSave, product: BazaarProduct): boolean {
  return !product.repeatable && save.purchases.some((purchase) => purchase.productId === product.id);
}

export function availableSeedPackets(save: BazaarSave, garden: GardenSave, cropId: CropId): number {
  const bought = save.purchases.filter((purchase) => purchase.productId === `seed-${cropId}`).length;
  return Math.max(0, 1 + bought - (garden.seedUse[cropId] ?? 0));
}

export function dailyMarket(date:string) {
  const n=Math.abs(dayNumber(date));
  // Southern hemisphere seasons, starting with December.
  const season=Math.floor((Number(date.slice(5,7))%12)/3);
  const crop=["tomato","pumpkin","cabbage","carrot"][season];
  return {
    coin:islandCoins[n%islandCoins.length],
    seed:seeds.find(s=>s.cropId===crop)!,
    season:["Summer","Autumn","Winter","Spring"][season],
    tip:["Tomatoes love the sun. Water at the base before the day heats up.",
      "Leave a little stalk on a pumpkin when you pick it.",
      "Tuck mulch around your cabbages to hold the moisture in.",
      "Loosen the soil so your carrots can grow straight."][season],
    letter:postcards[n%postcards.length],
  };
}
export function coinCount(save:BazaarSave){
  return islandCoins.filter(coin=>isProductOwned(save,coin)).length;
}
export function shopPrice(product:BazaarProduct,save:BazaarSave,date:string){
  const deal=dailyMarket(date);
  const discount=product===deal.coin?3:product===deal.seed?1:0;
  const collector=product.id.startsWith("token-")&&coinCount(save)>=3?1:0;
  return Math.max(1,product.price-discount-collector);
}

export type PurchaseResult =
  | { ok: true; save: BazaarSave }
  | { ok: false; reason: "missing" | "owned" | "funds" | "invalid" | "locked" };

export function purchaseProduct(
  save: BazaarSave,
  productId: string,
  companionId: string,
  date: string,
  balance: number,
  natal?: NatalSigns,
): PurchaseResult {
  const mystery=productId==="seed-surprise";
  const product=mystery?seeds[Math.floor(Math.random()*seeds.length)]:productFor(productId);
  if (!product || !/^[\w-]{1,120}$/.test(companionId) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isSafeInteger(balance) || balance < 0) {
    return { ok: false, reason: "invalid" };
  }
  if (isProductOwned(save, product)) return { ok: false, reason: "owned" };
  if (product.retired) return { ok: false, reason: "missing" };
  if (!isUnlocked(save, product, natal)) return { ok: false, reason: "locked" };
  const price=mystery?2:shopPrice(product,save,date);
  if (balance < price) return { ok: false, reason: "funds" };
  const purchaseId = `purchase-${save.purchases.length + 1}`;
  return {
    ok: true,
    save: {
      ...save,
      purchases: [...save.purchases, { id: purchaseId, companionId, productId:product.id, date, shards:price }],
    },
  };
}

/**
 * Your stall at the Bazaar. Gemini's island unlocks trading: visiting Starlings buy what the other shores gave you,
 * garden produce and camp finds, for star-shards. Each day one good is wanted and fetches a little more.
 * Selling records a sale; the garden basket and the camp counts are never rewritten, so stock is what you have minus what you sold.
 */
export type StallGood = { id: string; name: string; price: number; icon: string | null };

const PRODUCE_PRICES: Partial<Record<CropId, number>> = { cabbage: 2, carrot: 3, wheat: 3, tomato: 4, pumpkin: 6 };
export const WANTED_BONUS = 2;

const WANTED_GOODS: readonly StallGood[] = [
  ...CROPS.map((crop) => ({ id: crop.id, name: crop.name, price: PRODUCE_PRICES[crop.id] ?? 3, icon: crop.produceIcon })),
  { id: "ember-crystal", name: "Ember crystal", price: 5, icon: null },
  { id: "obsidian-shard", name: "Obsidian shard", price: 9, icon: null },
  { id: "rare-catch", name: "Rare catch from Cherry Cove", price: 8, icon: null },
];

/** Gems from the Mount Basquiat walk trade here too, but are never the visitor's wanted good. */
export const STALL_GOODS: readonly StallGood[] = [
  ...WANTED_GOODS,
  ...GEMS.map((gem) => ({ id: gem.id, name: gem.name, price: gem.price, icon: null })),
];

export function isGemGood(goodId: string): boolean {
  return GEMS.some((gem) => gem.id === goodId);
}

/** The visitors who stop by the stall. One comes each day, and asks for the wanted good. */
export const STALL_VISITORS: readonly string[] = [
  "A Starling from the garden shore",
  "A courier hopping between the twin villages",
  "A lantern-maker from the west bridge",
  "A stargazer back from Mount Basquiat",
  "A chatty trader with a satchel full of shells",
];

function dayNumber(date: string): number {
  return Math.floor(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / 86400000);
}

/** The good wanted today and who wants it. The same all day for everyone. */
export function wantedToday(date: string): { good: StallGood; visitor: string } {
  const n = Math.abs(dayNumber(date));
  return { good: WANTED_GOODS[n % WANTED_GOODS.length], visitor: STALL_VISITORS[n % STALL_VISITORS.length] };
}

export function stallPrice(good: StallGood, date: string): number {
  return good.price + (wantedToday(date).good.id === good.id ? WANTED_BONUS : 0);
}

function sales(save: BazaarSave): BazaarSale[] {
  return save.sales ?? [];
}

export function soldCount(save: BazaarSave, goodId: string): number {
  return sales(save).filter((sale) => sale.goodId === goodId).length;
}

/** How many of a good are on hand to sell. */
export function stallStock(save: BazaarSave, garden: GardenSave, camp: Pick<CampSave, "crystals" | "obsidian">, goodId: string, cove?: Pick<CoveSave, "rare"> | null, gems?: Pick<GemSave, "found"> | null): number {
  const have = isGemGood(goodId) ? gems?.found[goodId] ?? 0
    : goodId === "rare-catch" ? cove?.rare?.length ?? 0
    : goodId === "ember-crystal" ? camp.crystals
    : goodId === "obsidian-shard" ? camp.obsidian
      : garden.basket[goodId as CropId] ?? 0;
  return Math.max(0, have - soldCount(save, goodId));
}

export type SaleResult = { ok: true; save: BazaarSave; shards: number } | { ok: false; reason: "missing" | "stock" | "invalid" };

export function sellGood(
  save: BazaarSave,
  goodId: string,
  companionId: string,
  date: string,
  garden: GardenSave,
  camp: Pick<CampSave, "crystals" | "obsidian">,
  cove?: Pick<CoveSave, "rare"> | null,
  gems?: Pick<GemSave, "found"> | null,
): SaleResult {
  const good = STALL_GOODS.find((entry) => entry.id === goodId);
  if (!good) return { ok: false, reason: "missing" };
  if (!/^[\w-]{1,120}$/.test(companionId) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, reason: "invalid" };
  if (stallStock(save, garden, camp, goodId, cove, gems) < 1) return { ok: false, reason: "stock" };
  const shards = stallPrice(good, date);
  const sale: BazaarSale = { id: `sale-${sales(save).length + 1}`, companionId, goodId, date, shards };
  return { ok: true, shards, save: { ...save, sales: [...sales(save), sale] } };
}
