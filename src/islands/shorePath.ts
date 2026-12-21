import type { Position } from "./campPath";

export type ShoreWalk = "garden" | "bazaar";
/** Garden spots: five plots (two rows of two, plus a smaller centre bed at the end of the path), then the well and the cottage. */
export const beds = [[-2,2],[2,2],[-2,-1.2],[2,-1.2],[0,-3],[-2,-4.9],[2,-4.9]];
export const GARDEN_PLOTS = 5;
export const WELL = 5, COTTAGE = 6;
/** Soil size of each plot (width across, depth along the path). The centre bed is smaller so it stays clear of the cottage. */
export function bedSoil(i:number){ return i===4?{w:1.3,d:.92}:{w:1.85,d:1.32}; }
/** Half-size of the solid area around a garden spot. */
function gardenBlock(i:number){ return i===4?{x:.85,z:.6}:i===COTTAGE?{x:1.08,z:1.32}:{x:1.08,z:.81}; }
export const stalls = [[-3,1.6],[-3,-1.6],[3,-1.6],[3,1.6]];
export const market = ["keepsakes","seeds","postcards","stall"] as const;

/** The closest spot within reach, so neighbouring plots never steal each other's prompt. */
function nearest(spots:number[][],x:number,z:number){
  let best=-1,bestD=1.54;
  spots.forEach(([sx,sz],i)=>{ const d=Math.hypot(sx-x,sz-z); if(d<bestD){best=i;bestD=d;} });
  return best;
}

/** Outdoor footing for the garden and the bazaar. The same limits the walk uses before anyone steps inside. */
export function shoreOpen(kind:ShoreWalk,x:number,z:number){
  const garden=kind==="garden";
  const spots=garden?beds:stalls;
  if(Math.abs(x)>4.18 || z>3.65 || z<(garden?-4:-3.65)) return false;
  if(!garden && Math.abs(x)<1.22 && Math.abs(Math.abs(z)-1.6)>.57) return false;
  return !spots.some(([sx,sz],i)=>{
    const half=garden?gardenBlock(i):{x:1.01,z:.81};
    return Math.abs(x-sx)<half.x && Math.abs(z-sz)<half.z;
  });
}

export function shorePath(kind:ShoreWalk) {
  let inside=false;
  const garden=kind==="garden";
  const spots=garden?beds:stalls;
  function allowed(x:number,z:number) {
    if(inside) return Math.abs(x)<2.14 && z<2.2 && z>-1.65 && !(Math.abs(x)<.96 && z<-.34);
    return shoreOpen(kind,x,z);
  }
  return {
    start:{x:garden?0:-1.65,z:3.25},
    elevation:(x:number,_z:number)=>garden||inside?0:Math.max(0,.28*(1-(x/1.47)**2)),
    indoors:()=>inside,
    setInside(value:boolean){ inside=value; },
    // Inside: the garden's tea table and door come after its seven outdoor spots; the shop counter and door after the four stalls.
    nearby:({x,z}:Position)=>inside ? (Math.hypot(x,z+1)<1.55?(garden?7:6):z>1.75?(garden?8:7):-1) : nearest(spots,x,z),
    walkStep(p:Position,dx:number,dz:number,dt:number) {
      const scale=2.5*Math.min(.06,Math.max(0,dt))/Math.max(1,Math.hypot(dx,dz));
      const x=allowed(p.x+dx*scale,p.z)?p.x+dx*scale:p.x;
      return {x,z:allowed(x,p.z+dz*scale)?p.z+dz*scale:p.z};
    }
  };
}
