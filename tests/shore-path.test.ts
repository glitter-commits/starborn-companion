import { expect, it } from "vitest";
import { COTTAGE, GARDEN_PLOTS, WELL, bedSoil, beds, shorePath, type ShoreWalk } from "../src/islands/shorePath";
import { PLOT_COUNT } from "../src/islands/garden";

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

it("reaches the four row beds from the path without crossing the soil",()=>{
  for(const side of [-1,1]){
    for(const [steps,index] of [[10,0],[35,2]]){
      const player=visit("garden");
      player.walk(0,-1,steps);
      expect(player.walk(side,0,16)).toBe(index+Number(side>0));
      expect(Math.abs(player.at().x)).toBeLessThan(1);
    }
  }
});

it("ends the main path at the fifth bed, with a way round it to the well and cottage",()=>{
  const player=visit("garden");
  expect(player.walk(0,-1,60)).toBe(4);
  expect(player.at().z).toBeGreaterThan(-2.45);
  for(const side of [-1,1]){
    const p=visit("garden");
    p.walk(0,-1,60);
    p.walk(side,0,16);
    expect(p.walk(0,-1,16)).toBe(side<0?WELL:COTTAGE);
  }
});

it("keeps every plot clear of the others, the well and the cottage",()=>{
  expect(GARDEN_PLOTS).toBe(PLOT_COUNT);
  const box=(i:number)=>{
    const [x,z]=beds[i]!, {w,d}=bedSoil(i);
    return {x0:x-w/2-.07,x1:x+w/2+.07,z0:z-d/2-.07,z1:z+d/2+.07};
  };
  // Measured footprints of the placed well and cottage models.
  const props=[{x0:-2.89,x1:-1.11,z0:-5.79,z1:-4.01},{x0:.43,x1:3.57,z0:-6.89,z1:-3.61}];
  const all=[...Array.from({length:GARDEN_PLOTS},(_,i)=>box(i)),...props];
  for(let a=0;a<all.length;a++) for(let b=a+1;b<all.length;b++){
    const A=all[a]!,B=all[b]!;
    expect(A.x1<=B.x0||B.x1<=A.x0||A.z1<=B.z0||B.z1<=A.z0).toBe(true);
  }
});

it("keeps the tea table solid and leaves a way back to the garden",()=>{
  const path=shorePath("garden");
  path.setInside(true);
  let p={x:0,z:1.42};
  for(let i=0;i<30;i++) p=path.walkStep(p,0,-1,.05);
  expect(path.nearby(p)).toBe(COTTAGE+1);
  expect(p.z).toBeGreaterThan(-.34);
  for(let i=0;i<30;i++) p=path.walkStep(p,0,1,.05);
  expect(path.nearby(p)).toBe(COTTAGE+2);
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
