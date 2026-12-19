import type { KeyValueStore } from "../storage";
export const coveKey="starborn.cove.v1";
export const shells=["Moon scallop","Spiral conch","Sunrise cockle"];
export const fishing=["Silver bream","Ribbonfish","Starlight ray"];
export const stops=[
  {x:0,z:5.25,label:"Fish from the jetty"},
  {x:-2.7,z:1.1,label:"Search the strand"},
  {x:2.8,z:1,label:"Explore the rock pool"},
  {x:-2.9,z:-2,label:"Look under the flowering tree"},
  {x:2.1,z:-2,label:"Enter the cottage"},
];
export interface CoveSave { shells:number[]; catches:number[]; chest:boolean }
export function readCove(store:KeyValueStore):CoveSave|null{
  try{
    const raw=store.getItem(coveKey);
    if(raw===null)return {shells:[],catches:[0,0,0],chest:false};
    const data=JSON.parse(raw);
    if(!Array.isArray(data.shells)||!data.shells.every((n:number)=>[0,1,2].includes(n))||
       !Array.isArray(data.catches)||data.catches.length!==3||!data.catches.every((n:number)=>Number.isSafeInteger(n)&&n>=0)||
       typeof data.chest!=="boolean")return null;
    return {...data,shells:[...new Set<number>(data.shells)]};
  }catch{return null;}
}
export function covePath(){
  let inside=false;
  function pass(x:number,z:number){
    if(inside)return Math.abs(x)<2.18&&z<2.16&&z>-1.7&&!(Math.abs(x)<.95&&z<-.5);
    if(z>1.82)return Math.abs(x)<.78&&z<5.81;
    return Math.abs(x)<4.28&&z>-3.5&&!(x>.68&&x<3.6&&z< -2.25)&&Math.hypot(x+3.15,z+2.9)>.65;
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
