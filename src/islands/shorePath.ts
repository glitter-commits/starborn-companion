import type { Position } from "./campPath";

export type ShoreWalk = "garden" | "bazaar";
export const beds = [[-2,1.6],[2,1.6],[-2,-1.6],[2,-1.6],[-2,-4.9],[2,-4.9]];
/** The fifth garden bed, by the gate. Plots 1-4 use beds[0..3]; beds[4] and beds[5] are the well and the cottage. */
export const bed5=[-2,3];
export const plotSpots=[...beds.slice(0,4),bed5];
/** Walk stop 8 is bed 5 (6 and 7 are the tea table and the door inside the cottage). */
export const BED5_STOP=8;
const away=[99,99];
export const stalls = [[-3,1.6],[-3,-1.6],[3,-1.6],[3,1.6]];
export const market = ["keepsakes","seeds","postcards","stall"] as const;

export function shorePath(kind:ShoreWalk) {
  let inside=false;
  const garden=kind==="garden";
  const spots=garden?[...beds,away,away,bed5]:stalls;
  function allowed(x:number,z:number) {
    if(inside) return Math.abs(x)<2.14 && z<2.2 && z>-1.65 && !(Math.abs(x)<.96 && z<-.34);
    if(Math.abs(x)>4.18 || z>3.65 || z<(garden?-4:-3.65)) return false;
    if(!garden && Math.abs(x)<1.22 && Math.abs(Math.abs(z)-1.6)>.57) return false;
    return !spots.some(([sx,sz],i)=>Math.abs(x-sx)<(garden?1.08:1.01) && Math.abs(z-sz)<(i===5?1.32:.81));
  }
  return {
    start:{x:garden?0:-1.65,z:3.25},
    elevation:(x:number,_z:number)=>garden||inside?0:Math.max(0,.28*(1-(x/1.47)**2)),
    indoors:()=>inside,
    setInside(value:boolean){ inside=value; },
    nearby:({x,z}:Position)=>inside ? (Math.hypot(x,z+1)<1.55?6:z>1.75?7:-1) : nearest(spots,x,z),
    walkStep(p:Position,dx:number,dz:number,dt:number) {
      const scale=2.5*Math.min(.06,Math.max(0,dt))/Math.max(1,Math.hypot(dx,dz));
      const x=allowed(p.x+dx*scale,p.z)?p.x+dx*scale:p.x;
      return {x,z:allowed(x,p.z+dz*scale)?p.z+dz*scale:p.z};
    }
  };
}

/** The closest stop within reach, so two beds side by side never steal each other's prompt. */
function nearest(spots:number[][],x:number,z:number){
  let best=-1,bestD=1.54;
  spots.forEach(([sx,sz],i)=>{const d=Math.hypot(sx-x,sz-z);if(d<bestD){best=i;bestD=d;}});
  return best;
}
