import { expect,it } from "vitest";
import { COVE_LINES, coveComplete, coveLine, covePath, readCove } from "../src/islands/cove";
import { availableSeedPackets, coinCount, dailyMarket, islandCoins, postcards, purchaseProduct, scoutLetter, shopPrice } from "../src/islands/bazaar";
import { emptyBazaar } from "../src/islands/bazaarStore";
import { emptyGarden } from "../src/islands/garden";
import { emptyInventory,grantKeepsakes } from "../src/islands/inventory";

it("keeps the walker on the jetty and lets them leave the cottage",()=>{
  const path=covePath();
  let p=path.start;
  for(let n=0;n<50;n++)p=path.walkStep(p,0,1,.05);
  expect(path.nearby(p)).toBe(0);
  for(let n=0;n<30;n++)p=path.walkStep(p,1,0,.05);
  expect(p.x).toBeLessThan(.78);
  path.setInside(true);
  expect(path.nearby({x:0,z:-.3})).toBe(5);
  expect(path.nearby({x:0,z:2})).toBe(6);
});

it("loads a fresh cove, rejects corrupt data and grants its keepsakes once",()=>{
  const store={getItem:()=>null,setItem:()=>{}};
  expect(readCove(store)?.shells).toEqual([]);
  expect(readCove({...store,getItem:()=>"{bad"})).toBeNull();
  const inv=grantKeepsakes(emptyInventory(),"cancer");
  expect(inv.keepsakes).toHaveLength(2);
  expect(grantKeepsakes(inv,"cancer")).toBe(inv);
});

it("charges the displayed coin special and stacks the collector reward after three coins",()=>{
  const date="2026-12-19",deal=dailyMarket(date);
  let save=emptyBazaar();
  for(const coin of islandCoins.filter(c=>c!==deal.coin).slice(0,3)){
    const result=purchaseProduct(save,coin.id,"test",date,100);
    if(!result.ok)throw Error("Purchase failed");
    save=result.save;
  }
  expect(coinCount(save)).toBe(3);
  const price=shopPrice(deal.coin,save,date);
  expect(price).toBe(deal.coin.price-4);
  const result=purchaseProduct(save,deal.coin.id,"test",date,price);
  expect(result.ok&&result.save.purchases[3].shards).toBe(price);
  expect(dailyMarket("2026-12-20").coin).not.toBe(deal.coin);
});

it("reveals a plantable mystery packet and has twelve distinct letters",()=>{
  const result=purchaseProduct(emptyBazaar(),"seed-surprise","test","2026-12-19",2);
  if(!result.ok)throw Error("No packet");
  expect(result.save.purchases[0].shards).toBe(2);
  const id=result.save.purchases[0].productId;
  expect(availableSeedPackets(result.save,emptyGarden(),id.slice(5) as Parameters<typeof availableSeedPackets>[2])).toBe(2);
  expect(new Set(postcards.map(card=>scoutLetter(card.id))).size).toBe(12);
});

it("marks the cove collection complete only with every shell and every fish",()=>{
  expect(coveComplete({shells:[0,1,2],catches:[1,2,1],chest:false})).toBe(true);
  expect(coveComplete({shells:[0,1],catches:[1,2,1],chest:true})).toBe(false);
  expect(coveComplete({shells:[0,1,2],catches:[1,0,3],chest:true})).toBe(false);
});

it("keeps unique Cherry Cove lines with expanded pools, with a clamped picker",()=>{
  const pools=Object.values(COVE_LINES);
  expect(pools.map(pool=>pool.length)).toEqual([8,8,7,7,7]);
  const all=pools.flat();
  expect(new Set(all).size).toBe(37);
  expect(all.every(line=>line.trim().length>20)).toBe(true);
  expect(coveLine("jetty",0)).toBe(COVE_LINES.jetty[0]);
  expect(coveLine("jetty",.999)).toBe(COVE_LINES.jetty.at(-1));
  expect(coveLine("shells",-1)).toBe(COVE_LINES.shells[0]);
  expect(coveLine("chest",2)).toBe(COVE_LINES.chest.at(-1));
  expect(COVE_LINES.listeningShell.join(" ")).toContain("Listening Shell");
  expect(COVE_LINES.cosmicPaintbrush.join(" ")).toContain("Cosmic Paintbrush");
});
