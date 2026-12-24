import { crater, onTrail, type Position, stops } from "./campPath";

export const seat = {x:-2.25,z:3.1};
export const destinations = [stops[0], stops[4], stops[1], stops[3], seat];
const distance = (a:Position,b:Position) => Math.hypot(a.x-b.x,a.z-b.z);

// A visibility graph keeps the route clear of the tent, lava and drop-offs.
const bends = [{x:-1.15,z:2.45},{x:1,z:2.45},{x:4,z:2.45},{x:4,z:0},
  ...Array.from({length:16},(_,i)=>({
    x:crater.x+3*Math.sin(i*Math.PI/8), z:crater.z+3*Math.cos(i*Math.PI/8)
  }))];

function clear(a:Position,b:Position) {
  const steps=Math.ceil(distance(a,b)/.04);
  for(let i=1;i<steps;i++){
    if(!onTrail(a.x+(b.x-a.x)*i/steps,a.z+(b.z-a.z)*i/steps)) return false;
  }
  return true;
}

export function campRoute(start:Position,target:Position):Position[] {
  // A tap on the prop itself should take you to its approach, not into its mesh.
  const end = onTrail(target.x,target.z) ? target :
    destinations.find(stop => distance(stop,target) < 1.35);
  if(!end) return [];
  if(clear(start,end)) return [end];
  const nodes=[start,...bends,end];
  const costs=nodes.map(()=>Infinity), parent:number[]=[];
  costs[0]=0;
  const remaining=new Set(nodes.keys());
  while(remaining.size){
    let i=-1;
    for(const j of remaining) if(costs[j]<(costs[i]??Infinity)) i=j;
    if(i<0) break;
    if(i===nodes.length-1){
      const path:Position[]=[];
      for(;i>0;i=parent[i]) path.unshift(nodes[i]);
      return path;
    }
    remaining.delete(i);
    for(const j of remaining){
      const next=costs[i]+distance(nodes[i],nodes[j]);
      if(next<costs[j] && clear(nodes[i],nodes[j])){
        costs[j]=next;
        parent[j]=i;
      }
    }
  }
  return [];
}
