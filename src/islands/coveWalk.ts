import * as T from "three";
import { wearableSprite } from "../room/spriteArt";
import { robedSprite } from "./robes";
import { loadPart } from "../room/gltfParts";
import { placeRowboat, placeTrailProps } from "./trailDressing";
import { NATURE_MODEL, ROWBOAT_MODEL } from "./trailProps";
import { COTTAGE_MODEL } from "./garden";
import { runWalk } from "./runWalk";
import { stops,covePath } from "./cove";
import { MOODS, applyMood, oceanMaterial, shadeForShadows } from "./atmosphere";

export async function openCove(root:HTMLElement,look:{moon:number;sun:number;robe?:string|null}={moon:11,sun:8},interact:(i:number)=>HTMLElement[]){
  const [art,house]=await Promise.all([wearableSprite(look.moon,"standing",look.sun).then(art=>robedSprite(art,look.robe)),loadPart("./"+COTTAGE_MODEL)]);
  if(!root.isConnected)return ()=>{};
  const scene=new T.Scene(),land=new T.Group(),beach=new T.Group(),room=new T.Group();
  // Warm low sun with soft shadows, cool sky bounce, rim light, a dusk sky dome and fog in its horizon colour (atmosphere.ts).
  applyMood(scene,MOODS.cove);
  scene.add(land);
  land.add(beach,room);
  room.userData.shadow=false;
  const block=new T.BoxGeometry(),round=new T.IcosahedronGeometry(1);
  const paints=new Map<number,T.Material>();
  let parent=beach;
  const gold=0xffde88;
  function shape(x:number,y:number,z:number,w:number,h:number,d:number,color:number,soft=false){
    if(!paints.has(color)) paints.set(color,color===gold?new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({color,flatShading:true}));
    const m=new T.Mesh(soft?round:block,paints.get(color)!);
    m.position.set(x,y,z);m.scale.set(w,h,d);
    parent.add(m);
    return m;
  }
  const sea=shape(0,-.62,0,80,.6,80,0x16548a);
  // Rippling sea with foam along the beach and round the jetty.
  const waves=oceanMaterial(MOODS.cove,{deep:0x0b2a5c,shallow:0x1fa3b0,shores:[[0,-1.42,4.65,3.75],[0,3.75,.88,2.1]]});
  sea.material=waves;
  const gleams:T.Mesh[]=[];
  for(let i=0;i<96;i++){
    const z=12*Math.cos(i*2.31),x=12*Math.sin(i*4.24);
    gleams.push(shape(x,-.29,z,.12+.54*(i%5)/5,.018,.038,i%6?0x74d4ed:gold));
  }
  shape(0,-.54,-1.42,9.3,1.08,7.28,0xe5ad82);
  for(let i=0;i<29;i++){
    const x=i*.32-4.48;
    shape(x,-.19,2.12+.1*Math.cos(i),.44,.17,.44,0xfce09a,true);
    shape(x,-.27,2.49+.13*Math.cos(i),.48,.045,.23,0xb4fff6,true);
  }
  for(let i=0;i<17;i++)shape(0,.06,1.67+i*.26,1.77,.12,.248,i%2?0xab643c:0xd98e57);
  for(const side of [-1,1])for(let i=0;i<4;i++){
    const z=2.1+i*1.19;
    shape(.86*side,.08,z,.155,1.26,.155,0x673439);
    shape(.86*side,.71,z,.2,.07,.2,0xf8cb88);
    if(i===3)shape(.86*side,.94,z,.12,.22,.12,gold,true);
  }
  shape(2.85,.018,1.09,1.14,.042,.94,0x239cae,true);
  for(let i=0;i<14;i++) shape(2.85+1.01*Math.sin(i*.45),.09,1.09+.87*Math.cos(i*.45),.3,.19,.24,i%2?0x695774:0x9486a0,true);
  for(const [x,z] of [[-3.15,-2.9],[-4,-.68],[-1.55,-4.2],[4,-3.7]]){
    shape(x,1.08,z,.27,2.16,.29,0x6d3647);
    for(let j=0;j<8;j++){
      const u=x+.76*Math.sin(j*2.4),v=z+.55*Math.cos(j*2.4);
      shape(u,2.15+.42*Math.sin(j*4),v,.79,.68,.73,[0x8966ba,0xb7a1ff,0xf6edff][j%3],true);
      shape(u,.033,v+.7,.11,.028,.068,0xffedd6,true);
    }
  }
  for(const [i,s] of stops.slice(1,4).entries()){
    for(let j=-2;j<=2;j++){
      const petal=shape(s.x+j*.086,.12,s.z,.077,.088,.245,[0xfff1c4,0x95ffe2,0xff8851][i],true);
      petal.rotation.y=-j*.26;
    }
    shape(s.x,.23,s.z+.12,.075,.075,.075,gold,true);
    shape(s.x,.54,s.z,.032,.32,.03,gold);
    shape(s.x,.54,s.z,.24,.038,.03,gold);
  }
  for(let i=0;i<38;i++){
    const t=i*.41;
    const x=1.72*Math.sin(t)+.08*Math.sin(i*32);
    shape(x,.012,-1.37+.47*Math.cos(t)+.05*Math.cos(i*12),.075,.018,.053,i%3?0xf3cf9e:0xb97f60,true);
  }
  for(let i=0;i<18;i++){
    const x=-3.9+.38*(i%6),z=-3.9+.39*Math.floor(i/6);
    shape(x,.13,z,.31,.24,.31,0x377268,true);
    shape(x,.34,z,.112,.108,.113,i%2?0xfaf2d6:0x916ed9,true);
  }
  const cottage=house.clone();
  const size=new T.Box3().setFromObject(cottage).getSize(new T.Vector3());
  cottage.scale.multiplyScalar(3.15/Math.max(size.x,size.z));
  const bounds=new T.Box3().setFromObject(cottage);
  const centre=bounds.getCenter(new T.Vector3());
  cottage.position.add(new T.Vector3(2.14-centre.x,-bounds.min.y,-3.79-centre.z));
  scene.add(cottage);
  shadeForShadows(cottage);
  const lamp=new T.PointLight(0xffaf59,6,4);
  lamp.position.set(2.05,1,-2.25);beach.add(lamp);
  // Lanterns light the beach path from the cottage to the jetty.
  for(const [x,z] of [[-2.6,1.8],[2.6,1.8],[-2.6,-1.2],[2.6,-1.2],[-1.2,-4.6],[1.2,-4.6]]){
    shape(x,.55,z,.07,1.1,.07,0x5a3326);
    shape(x,1.15,z,.2,.22,.2,gold,true);
    const glow=new T.PointLight(0xffc070,3.2,4.2);
    glow.position.set(x,1.15,z);beach.add(glow);
  }
  const orb=shape(-.35,1.34,-6.45,1,1,1,gold,true);
  orb.scale.multiplyScalar(.78);
  for(let i=0;i<22;i++)shape(-.35+.69*Math.cos(i*7),-.255,-5.45-.14*i,.14+.36*(i%3),.018,.033,gold);
  parent=room;
  for(let i=-8;i<=8;i++)shape(i*.31,-.082,0,.304,.16,5.3,i%2?0x945344:0xb3704c);
  shape(0,1.7,-2.6,5.3,3.4,.12,0x307585);
  shape(0,1.76,-2.49,2.8,1.88,.06,0x192c64);
  shape(-.51,2.18,-2.32,.35,.35,.11,gold,true);
  for(const side of [-1,1]){
    shape(1.42*side,1.82,-2.35,.24,2.12,.28,0xffefe1);
    shape(side*2.54,.65,-.1,.16,1.3,5,0x35777a);
    shape(side*1.72,1.54,-2.13,.21,.32,.21,gold,true);
    shape(side*1.72,1.87,-2.13,.24,.065,.24,0x75452a);
    shape(side*1.72,1.23,-2.13,.24,.065,.24,0x75452a);
    shape(side*1.76,.34,-1.68,.79,.7,.76,0x53afb7);
  }
  shape(0,.017,.44,1.7,.032,1.45,0xf9d992,true);
  shape(0,.35,-1.08,1.51,.7,.78,0x733324);
  shape(0,.76,-1.08,1.59,.17,.83,0xb96c2a);
  for(const x of [-.6,0,.6])shape(x,.46,-1.08,.12,.83,.85,gold);
  shape(0,.46,-.64,.24,.28,.066,gold);
  shape(0,.45,-.59,.048,.12,.036,0x5f3623);
  for(let i=0;i<14;i++)shape(Math.sin(i*7)*1.25,1.32+.12*Math.cos(i*42),-2.31,.14,.02,.033,0x75ccee);
  shape(0,.018,2.14,1.54,.04,.38,0x56d1cc);
  const path=covePath();
  function inside(on:boolean){
    path.setInside(on);room.visible=on;beach.visible=cottage.visible=!on;
  }
  inside(false);
  let open=true;
  // Forest tufts on the sand, and a rowboat moored beside the jetty (trailProps.ts). Neither sits on the walk.
  void Promise.all([loadPart("./"+NATURE_MODEL), loadPart("./"+ROWBOAT_MODEL)]).then(([nature, boat])=>{
    if(!open) return;
    placeTrailProps(beach, nature, "cove");
    placeRowboat(beach, boat);
  }).catch(()=>{});
  return runWalk(root,scene,land,art,{
    ...path,title:"Cherry Cove",home:"Back to beach",reset:()=>inside(false),
    distance:()=>path.indoors()?1:1.36,
    label:i=>i===6?"Back outside":i===5?"Open the treasure chest":stops[i].label,
    hint:()=>path.indoors()?"Chest ↑ · Beach ↓":"Tree ↖ · Cottage ↗ · Jetty ↓",
    transition(i,p){
      if(i!==4&&i!==6)return false;
      inside(i===4);
      p.x=i===4?0:2.1;p.z=i===4?1.26:-.82;
      return true;
    },
    interact,
    dispose:()=>{ open=false; },
    animate(t,motion){
      if(!motion||path.indoors())return;
      waves.uniforms.time.value=(t*.001)%628.3;
      sea.position.y=-.62+.017*Math.cos(t*.002);
      gleams.forEach((m,i)=>m.scale.x=.27+.21*Math.sin(t*.002+i));
    }
  });
}
