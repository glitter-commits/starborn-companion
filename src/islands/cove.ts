import type { KeyValueStore } from "../storage";
export const coveKey="starborn.cove.v1";
export const shells=["Moon scallop","Spiral conch","Sunrise cockle"];
export const fishing=["Silver bream","Ribbonfish","Starlight ray"];
/**
 * Today's rare catch (Families of fun review, 19/12/2026): a reason to come back after the shells and fish are all found.
 * One rare fish a day, the same for everyone. The first fish you land each day is it, and Pearl's stall pays extra for it.
 */
export const RARE_FISH=["Moonpearl koi","Comet eel","Aurora snapper","Cherry-fin wrasse","Lantern squid","Tide-glass seahorse","Sunset grouper"];
const RARE_DAY=/^\d{4}-\d{2}-\d{2}$/;
export function rareToday(date:string):string{
  const n=Math.floor(Date.UTC(+date.slice(0,4),+date.slice(5,7)-1,+date.slice(8,10))/86400000);
  return RARE_FISH[((Number.isFinite(n)?n:0)%RARE_FISH.length+RARE_FISH.length)%RARE_FISH.length]!;
}
/** True when today's rare catch is still waiting on the jetty. */
export function rareWaiting(save:Pick<CoveSave,"rare">,date:string):boolean{
  return RARE_DAY.test(date)&&!(save.rare??[]).includes(date);
}
/** Lands today's rare catch: adds the date once. Returns the same save if it was already landed. */
export function landRare<T extends Pick<CoveSave,"rare">>(save:T,date:string):T{
  return rareWaiting(save,date)?{...save,rare:[...(save.rare??[]),date]}:save;
}
/** Cherry Cove flavour lines (19/12/2026): one pool per stop, picked at random in islandActivityUi. Cosy, anti-grind: a short visit always counts. */
export const COVE_LINES={
  jetty:[
    "Salt on the breeze, pink cherry blossom petals drifting past the posts — the jetty is showing off a bit tonight.",
    "The water under the jetty is that deep Perth-coast blue that makes every ripple look deliberate.",
    "A short sesh off the jetty still counts. The tide is not keeping score, and neither is the cove.",
    "Something small keeps investigating the float, then thinking better of it. Fair enough.",
    "The lanterns make little gold roads on the water. The fish appear unimpressed, which feels on brand.",
    "Bare feet, warm planks, no rush. If nothing bites, the sunset has still done its job.",
    "Sit with your feet just above the water. Now watch the reflections.",
    "I’m trying to think like a fish. So far I’m mostly thinking about lunch.",
  ],
  shells:[
    "The rock pool holds a whole sky in miniature, plus one shell that clearly wanted to be found.",
    "Tide-pool rules: look closely, tread gently, leave the residents to their tiny dramas.",
    "Pink crystal glints in the wet sand nearby — pretty, but the shells are the ones with the story.",
    "This one has been polished by every tide that bothered to visit. It wears it well.",
    "A hermit crab gives you the side-eye from two pools over. No hard feelings; you are only borrowing the view.",
    "Three shells is the whole set, not a starting point for a hundred. The cove believes in finishing things.",
    "That little pool has a whole neighbourhood in it.",
    "One side’s all rough and the other’s like pearl.",
  ],
  chest:[
    "The cottage chest smells faintly of cedar, sea salt and somebody's good intentions.",
    "Three shell-shaped hollows, exactly shell-sized. Subtlety was never the chest's strong suit.",
    "The lid creaks like it has been practising that entrance all week.",
    "Inside the cottage, everything is soft light and quiet ticking — the chest fits right in.",
    "No lock, no riddle, no timer. Just three shells and a lid that trusts you.",
    "The chest opens once and means it. Some treasures prefer a single good reveal.",
    "The hinge squeaks exactly one note higher than the door.",
  ],
  listeningShell:[
    "Hold the Listening Shell to your ear and the cove plays back its favourite tide, on loop, forever.",
    "It does not predict anything. It just remembers the sea very, very well.",
    "Somewhere inside that spiral, a wave is still arriving. It never quite lands, and that is the point.",
    "The shell hums a note lower than the lanterns and warmer than the breeze.",
    "Listen long enough and your breathing slows to tide pace. The shell takes full credit.",
    "Every so often it throws in a gull for realism. Cheeky, but accurate.",
    "Put it to your ear. I think the sea’s still talking.",
  ],
  cosmicPaintbrush:[
    "The Cosmic Paintbrush leaves a faint sparkle wherever it points, as if the stars are taking notes.",
    "One stroke and the dusk goes a shade deeper. Two, and you are showing off.",
    "It paints best slowly. Rush it and the bristles go all comet-tail about it.",
    "Pink cherry blossom petals stick to the ferrule no matter how often you clean it. It has a look now.",
    "The brush does not need paint, permission or a plan. A wall and a quiet minute will do.",
    "Somewhere, a constellation is missing a little shine. The brush is not apologising.",
    "I’d start with the bit where the sky touches the water.",
  ],
} as const;
export type CoveLineKind=keyof typeof COVE_LINES;
/** One line from a pool; roll is injectable for tests and clamped, so any number is safe. */
export function coveLine(kind:CoveLineKind,roll=Math.random()):string{
  const pool=COVE_LINES[kind];
  return pool[Math.min(pool.length-1,Math.max(0,Math.floor(roll*pool.length)))]!;
}
export const stops=[
  {x:0,z:5.25,label:"Fish from the jetty"},
  {x:-2.7,z:1.1,label:"Search the strand"},
  {x:2.8,z:1,label:"Explore the rock pool"},
  {x:-2.9,z:-2,label:"Look under the flowering tree"},
  {x:2.1,z:-2,label:"Enter the cottage"},
];
export interface CoveSave { shells:number[]; catches:number[]; chest:boolean; /** Days you landed the rare catch (YYYY-MM-DD). */ rare?:string[] }
export function readCove(store:KeyValueStore):CoveSave|null{
  try{
    const raw=store.getItem(coveKey);
    if(raw===null)return {shells:[],catches:[0,0,0],chest:false,rare:[]};
    const data=JSON.parse(raw);
    if(!Array.isArray(data.shells)||!data.shells.every((n:number)=>[0,1,2].includes(n))||
       !Array.isArray(data.catches)||data.catches.length!==3||!data.catches.every((n:number)=>Number.isSafeInteger(n)&&n>=0)||
       typeof data.chest!=="boolean")return null;
    const rare=Array.isArray(data.rare)?[...new Set<string>(data.rare.filter((d:unknown):d is string=>typeof d==="string"&&RARE_DAY.test(d)))]:[];
    return {...data,shells:[...new Set<number>(data.shells)],rare};
  }catch{return null;}
}
/** Outdoor beach and jetty footing. The same limits the walk uses before anyone steps inside. */
export function coveOpen(x:number,z:number){
  if(z>1.82)return Math.abs(x)<.78&&z<5.81;
  return Math.abs(x)<4.28&&z>-3.5&&!(x>.68&&x<3.6&&z< -2.25)&&Math.hypot(x+3.15,z+2.9)>.65;
}
export function covePath(){
  let inside=false;
  function pass(x:number,z:number){
    if(inside)return Math.abs(x)<2.18&&z<2.16&&z>-1.7&&!(Math.abs(x)<.95&&z<-.5);
    return coveOpen(x,z);
  }
  return {
    start:{x:0,z:0},
    setInside(value:boolean){inside=value;},
    indoors:()=>inside,
    elevation:(_x:number,z:number)=>!inside&&z>1.55 ? .12 : 0,
    nearby:({x,z}:{x:number;z:number})=>inside?(z>1.72?6:Math.hypot(x,z+1.1)<1.45?5:-1):
      stops.findIndex(s=>Math.hypot(x-s.x,z-s.z)<1.03),
    walkStep(p:{x:number;z:number},dx:number,dz:number,dt:number){
      const scale=2.65*Math.min(.06,Math.max(0,dt))/Math.max(1,Math.hypot(dx,dz));
      const x=pass(p.x+dx*scale,p.z)?p.x+dx*scale:p.x;
      return {x,z:pass(x,p.z+dz*scale)?p.z+dz*scale:p.z};
    }
  };
}
/** All three shells found and each fish landed at least once. */
export function coveComplete(save:CoveSave):boolean{
  return shells.every((_,i)=>save.shells.includes(i))&&save.catches.every(n=>n>0);
}
