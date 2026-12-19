import { expect, it } from "vitest";
import { shorePath, type ShoreWalk } from "../src/islands/shorePath";

function visit(kind:ShoreWalk) {
  const path=shorePath(kind);
  let p=path.start;
  return {
    walk(x:number,z:number,n:number){
      for(let j=0;j<n;j++) p=path.walkStep(p,x,z,.05);
      return path.nearby(p);
    },
    at:()=>p,
  };
}

it("reaches each garden bed, the well and cottage without crossing the soil",()=>{
  for(const side of [-1,1]){
    for(const [steps,index] of [[13,0],[39,2],[57,4]]){
      const player=visit("garden");
      player.walk(0,-1,steps);
      expect(player.walk(side,0,16)).toBe(index+Number(side>0));
      if(index<4) expect(Math.abs(player.at().x)).toBeLessThan(1);
    }
  }
});

it("keeps the tea table solid and leaves a way back to the garden",()=>{
  const path=shorePath("garden");
  path.setInside(true);
  let p={x:0,z:1.42};
  for(let i=0;i<30;i++) p=path.walkStep(p,0,-1,.05);
  expect(path.nearby(p)).toBe(6);
  expect(p.z).toBeGreaterThan(-.34);
  for(let i=0;i<30;i++) p=path.walkStep(p,0,1,.05);
  expect(path.nearby(p)).toBe(7);
});

it("crosses both bridges to all four stalls and keeps feet out of the canal",()=>{
  const player=visit("bazaar");
  expect(player.walk(0,-1,13)).toBe(0);
  expect(player.walk(1,0,26)).toBe(3);
  expect(player.walk(0,-1,26)).toBe(2);
  expect(player.walk(-1,0,26)).toBe(1);
  player.walk(0,1,13);
  player.walk(1,0,30);
  expect(player.at().x).toBeLessThan(-1.2);
});

it("lets the Starling walk from the shop door to the counter and back on a level floor",()=>{
  const path=shorePath("bazaar");
  path.setInside(true);
  let p={x:0,z:1.42};
  expect(path.elevation(p.x,p.z)).toBe(0);
  expect(path.nearby(p)).toBe(-1);
  for(let j=0;j<24;j++)p=path.walkStep(p,0,-1,.05);
  expect(path.nearby(p)).toBe(6);
  expect(p.z).toBeGreaterThan(-.34);
  for(let j=0;j<24;j++)p=path.walkStep(p,0,1,.05);
  expect(path.nearby(p)).toBe(7);
  path.setInside(false);
  expect(path.elevation(0,1.6)).toBeGreaterThan(0);
});

it("reaches the fifth bed by the gate and picks the nearest bed",()=>{
  const player=visit("garden");
  player.walk(-1,0,16);
  expect(player.walk(0,0,0)).toBe(8);
  expect(player.at().x).toBeGreaterThan(-1);
});
