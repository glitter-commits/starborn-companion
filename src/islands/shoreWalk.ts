import * as T from "three";
import { wearableSprite } from "../room/spriteArt";
import { robedSprite } from "./robes";
import { loadPart, partClips } from "../room/gltfParts";
import { placeTrailProps } from "./trailDressing";
import { NATURE_MODEL } from "./trailProps";
import { BAMBOO_MODEL, WINDMILL_MODEL, placeBambooGrove, placeWindmillHouse } from "./sceneLandmarks";
import { COTTAGE_LANDMARK_MODEL, FOLIAGE_MODEL, placeGardenFoliage, placeMedievalCottage } from "./stagedWorld";
import { COTTAGE_MODEL, WELL_MODEL } from "./garden";
import { COTTAGE, GARDEN_PLOTS, WELL as WELL_SPOT, bedSoil, beds, market, stalls, shorePath, type ShoreWalk } from "./shorePath";
import { runWalk } from "./runWalk";
import { SHOPS } from "./shops";
import { walkHow } from "./walkHint";
import { MOODS, applyMood, oceanMaterial, shadeForShadows } from "./atmosphere";
import { contactShadow } from "./walkFx";
import { keeperLife, landmarkCues, speechBubble } from "./landmarks";

/** A painted wooden shop sign with the shop and keeper names, drawn on a canvas.
 *  It ignores fog and tone mapping so the paint stays bright and readable at night. */
function shopSign(name:string,keeper:string,tint:string){
  const canvas=document.createElement("canvas");
  canvas.width=512; canvas.height=208;
  const g=canvas.getContext("2d");
  if(g){
    const board=(x:number,y:number,w:number,h:number,r:number)=>{
      g.beginPath(); g.moveTo(x+r,y); g.arcTo(x+w,y,x+w,y+h,r); g.arcTo(x+w,y+h,x,y+h,r);
      g.arcTo(x,y+h,x,y,r); g.arcTo(x,y,x+w,y,r); g.closePath();
    };
    board(4,4,504,200,30); g.fillStyle=tint; g.fill();
    board(18,18,476,172,20); g.fillStyle="#8a4b29"; g.fill();
    // Painted planks with a little grain.
    g.save(); board(18,18,476,172,20); g.clip();
    for(let y=18;y<190;y+=43){
      g.fillStyle=(y/43)%2<1?"#9c5a31":"#8f502b"; g.fillRect(18,y,476,43);
      g.fillStyle="rgba(60,25,10,.35)"; g.fillRect(18,y,476,3);
      g.strokeStyle="rgba(255,220,170,.12)"; g.lineWidth=2;
      g.beginPath(); g.moveTo(40,y+22); g.bezierCurveTo(180,y+14,320,y+30,470,y+20); g.stroke();
    }
    g.restore();
    g.fillStyle="#ffd25e";
    for(const [x,y] of [[34,34],[478,34],[34,174],[478,174]]){ g.beginPath(); g.arc(x,y,7,0,7); g.fill(); }
    g.textAlign="center"; g.lineJoin="round";
    g.font="bold 58px Georgia, serif"; g.lineWidth=9; g.strokeStyle="#3b1a0c";
    g.strokeText(name,256,100,440); g.fillStyle="#fff1c8"; g.fillText(name,256,100,440);
    g.font="italic 36px Georgia, serif"; g.lineWidth=7;
    g.strokeText(keeper,256,158,420); g.fillStyle="#ffd25e"; g.fillText(keeper,256,158,420);
  }
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  const sprite=new T.Sprite(new T.SpriteMaterial({map:texture,fog:false,toneMapped:false,depthWrite:false}));
  sprite.scale.set(2,.81,1);
  return sprite;
}

export async function openShore(root:HTMLElement,kind:ShoreWalk,look:{moon:number;sun:number;robe?:string|null}={moon:11,sun:8},
  interact:(index:number)=>HTMLElement[],models:()=>string[]) {
  const garden=kind==="garden";
  const [art,props]=await Promise.all([wearableSprite(look.moon,"standing",look.sun).then(art=>robedSprite(art,look.robe)),
    Promise.all((garden?[WELL_MODEL,COTTAGE_MODEL]:['models/bazaar/village.glb']).map(path=>loadPart("./"+path)))]);
  const portraits=garden?[]:await Promise.all([3,1,10,11].map((moon,i)=>wearableSprite(moon,"standing",[4,5,2,8][i])));
  if(!root.isConnected) return ()=>{};
  const path=shorePath(kind);
  const scene=new T.Scene(),land=new T.Group();
  // Warm sun with soft shadows, cool sky bounce, rim light, a sky dome and fog in its horizon colour (atmosphere.ts).
  const mood=garden?MOODS.garden:MOODS.bazaar;
  applyMood(scene,mood);
  scene.add(land);
  const outdoors=new T.Group(),room=new T.Group();
  room.userData.shadow=false;
  land.add(outdoors,room);
  const assets=new T.Group();
  scene.add(assets);
  let building=outdoors;
  function interior(on:boolean){
    path.setInside(on);
    outdoors.visible=!on;
    assets.visible=!on;
    room.visible=on;
  }
  interior(false);
  const cube=new T.BoxGeometry(),leaf=new T.IcosahedronGeometry(1);
  const materials=new Map<number,T.Material>();
  function shape(x:number,y:number,z:number,w:number,h:number,d:number,color:number,round=false){
    if(!materials.has(color)) materials.set(color,color===0xffdb6a?
      new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({color,flatShading:true}));
    const mesh=new T.Mesh(round?leaf:cube,materials.get(color)!);
    mesh.position.set(x,y,z);
    mesh.scale.set(w,h,d);
    building.add(mesh);
    return mesh;
  }
  function place(source:T.Group,x:number,z:number,width:number,y=0){
    const model=source.clone();
    const size=new T.Box3().setFromObject(model).getSize(new T.Vector3());
    model.scale.multiplyScalar(width/Math.max(size.x,size.z,size.y*.82));
    const bounds=new T.Box3().setFromObject(model);
    const centre=bounds.getCenter(new T.Vector3());
    model.position.add(new T.Vector3(x-centre.x,y-bounds.min.y,z-centre.z));
    assets.add(model);
    shadeForShadows(model);
    return model;
  }
  let shop=0;
  // Shopkeepers come alive (20/12/2026): idle breathing and sway, a head turn and wave when the Starling comes near, a greeting bubble.
  const greetings=["Fresh coins!","Seeds, love?","Post it here!","Crates inside!"];
  const lives:ReturnType<typeof keeperLife>[]=[];
  const bubbles:ReturnType<typeof speechBubble>[]=[];
  const keepers=portraits.map(canvas=>{
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    const sprite=new T.Sprite(new T.SpriteMaterial({map}));
    sprite.scale.set(1.65*canvas.width/canvas.height,1.65,1);
    sprite.position.set(0,1.22,-1.84);
    // A soft contact shadow at the keeper's feet, so they stand on the shop floor rather than float.
    const blob=contactShadow(1.1,.5);
    blob.position.set(0,.02,-1.84);
    sprite.userData.blob=blob;
    room.add(sprite,blob);
    return sprite;
  });
  const water=shape(0,-.57,0,65,.3,65,garden?0x329aa3:0x205782);
  // Rippling sea with foam round the garden island, or round the bazaar's two market quays and back terrace.
  const ocean=oceanMaterial(mood,garden?{deep:0x1d6f86,shallow:0x5cc7c0,shores:[[0,-1.4,4.95,5.8]]}:
    {deep:0x10305e,shallow:0x2f7a9a,shores:[[-3.9,0,2.72,4.3],[3.9,0,2.72,4.3],[0,-5.7,4.8,1.5]]});
  water.material=ocean;
  for(let i=0;i<70;i++){
    const x=10*Math.sin(i*72),z=11*Math.cos(i*14);
    shape(x,-.41,z,.14+.28*(i%3),.012,.045,0x72d6cd);
  }
  const wood=0x773e32, gold=0xffdb6a;
  let alive=true;
  const planted:(T.Group|undefined)[]=[];
  const current:string[]=[];
  function refresh(){
    models().forEach((url,i)=>{
      if(current[i]===url) return;
      current[i]=url;
      planted[i]?.removeFromParent();
      if(url) void loadPart("./"+url).then(asset=>{
        if(alive && current[i]===url) planted[i]=place(asset,beds[i][0],beds[i][1],i===4?1:1.22,.16);
      }).catch(()=>{current[i]="";});
    });
  }
  if(garden){
    shape(0,-.54,-1.4,9.9,1.08,11.6,0x89af51);
    // The main path runs up to the centre bed; cross paths sit between the rows and in front of the centre bed.
    shape(0,.012,.9,1.46,.02,6.8,0xe2b67a);
    for(const z of [.4,-2.23]) shape(0,.015,z,7.7,.02,z<0?.5:1,0xe2b67a);
    for(let i=0;i<25;i++) shape(.17*Math.sin(i),.036,3.7-i*.34,.44,.012,.17,0xffd794,true);
    for(let i=0;i<15;i++){
      const x=(i-7)*.68;
      shape(x,.71,-6.83,.19,1.42,.19,wood);
      shape(x,1.73+.26*Math.cos(i),-6.83,.91,1.18,.86,i%3?0x428c51:0xd97672,true);
    }
    for(const side of [-1,1])for(let i=0;i<17;i++){
      const x=side*(.95+.33*Math.sin(i)**2),z=3.38-i*.43;
      if(Math.abs(z-.4)<.6||Math.abs(z+2.23)<.4||[2,-1.2].some(row=>Math.abs(z-row)<.83)) continue;
      shape(x,.1,z,.24,.16,.24,0x49853b,true);
      shape(x,.24,z,.11,.093,.11,i%2?0xff9374:0xffefab,true);
    }
    beds.slice(0,GARDEN_PLOTS).forEach(([x,z],n)=>{
      const {w,d}=bedSoil(n),rows=n===4?1:2;
      shape(x,.07,z,w,.14,d,0x693524);
      for(const side of [-1,1]){
        shape(x,.12,z+side*(d/2+.02),w+.13,.23,.09,0xac6032);
        shape(x+side*(w/2+.015),.12,z,.1,.23,d+.04,0xd78740);
      }
      for(let i=-rows;i<=rows;i++) shape(x+i*.32,.15,z,.12,.05,d*.43,0x925536,true);
    });
    for(const side of [-1,1]) for(let i=0;i<8;i++){
      const x=side*4.58,z=3.5-i*1.37;
      shape(x,.47,z,.26,1,.26,wood);
      shape(x,1.18,z,.71,.88,.76,i%3?0x438756:0x83ab35,true);
      for(let j=0;j<4;j++) shape(x-side*.68,.17,z+j*.26,.13,.18,.12,[0xff7b86,0xffe490,0xef85cf][(i+j)%3],true);
    }
    place(props[0],-2,-4.9,1.78);
    place(props[1],2,-5.25,3.28);
    refresh();
  } else {
    for(const side of [-1,1]){
      shape(3.9*side,-.54,0,5.44,1.08,8.6,0x674053);
      for(let i=0;i<32;i++)shape(side*3.9,.008,i*.265-4.1,5.41,.025,.25,i%2?0xb06c45:0xa45e41);
      for(const z of [-3.7,0,3.7]){
        shape(side*1.23,.62,z,.074,1.25,.074,wood);
        shape(side*1.23,1.33,z,.135,.23,.135,gold,true);
        for(const y of [1.13,1.53]) shape(side*1.23,y,z,.16,.055,.16,0x8b3433);
      }
    }
    for(const z of [-1.6,1.6]) for(let i=-7;i<=7;i++){
      const x=i*.19,y=path.elevation(x,z);
      shape(x,y-.045,z,.187,.1,1.44,0xd88347).rotation.z=-x*.24;
      for(const side of [-1,1]){
        shape(x,y+.34,z+side*.69,.2,.07,.08,0xb73f2a).rotation.z=-x*.24;
        if(i%3===0)shape(x,y+.15,z+side*.69,.08,.38,.08,wood);
      }
    }
    const kit=props[0];
    const houses=["house_lvl3","farm_house_lvl5","house_lvl6","tower_lvl4"];
    const house=(index:number,x:number,z:number,width:number)=>{
      const part=kit.getObjectByName(houses[index]);
      if(!part) return;
      const group=new T.Group();
      group.add(part.clone());
      place(group,x,z,width);
    };
    shape(0,-.55,-5.7,9.6,1.1,3,0x604258);
    for(let i=0;i<5;i++) house((i+1)%4,2*i-4,-5.5,2.12);
    stalls.forEach(([x,z],i)=>{
      const tint=[0xc74262,0x1aa998,0x5a6bd8,0xec782d][i];
      house(i,Math.sign(x)*5.38,z,2.6);
      shape(x,.34,z,1.81,.68,1.15,wood);
      shape(x,.7,z,1.94,.1,1.28,0xe5994f);
      for(const side of [-1,1]) {
        shape(x+side*.83,1.13,z-.44,.09,2.26,.09,wood);
        shape(x+side*.83,1.65,z+.48,.13,.22,.13,gold,true);
      }
      for(let j=-4;j<=4;j++){
        const c=j%2?0xffe6ad:tint;
        shape(x+j*.23,2.11,z,.231,.12,1.63,c).rotation.x=.23;
        shape(x+j*.23,1.91,z+.78,.13,.15,.09,c,true);
        shape(x+j*.18,.86,z+.23,.105,.14,.11,[0xffbd25,0x87cf44,0xefa7cc][(j+4)%3],i!==2);
      }
      const shop=SHOPS[market[i]];
      const sign=shopSign(shop.name,shop.keeper,"#"+tint.toString(16).padStart(6,"0"));
      sign.position.set(x,2.8,z+.45);
      building.add(sign);
      for(const side of [-.6,.6]) shape(x+side,2.36,z+.45,.03,.3,.03,gold);
      // The keeper stands behind the counter: body, apron and head in the shop's colour, on a pivot at their feet
      // so they can breathe, sway, turn to the Starling and wave (landmarks.ts).
      const keeper=new T.Group(), head=new T.Group(), arm=new T.Group();
      keeper.position.set(x,.71,z-.3);
      head.position.set(0,.79,0);
      arm.position.set(.2,.6,0);
      building.add(keeper);
      keeper.add(shape(x,1.02,z-.3,.34,.62,.3,tint),shape(x,1.02,z-.13,.26,.4,.04,0xffe6ad),head,arm);
      keeper.children.slice(0,2).forEach(m=>m.position.set(m.position.x-x,m.position.y-.71,m.position.z-z+.3));
      head.add(shape(0,0,0,.17,.17,.17,0xf2c4a0,true));
      arm.add(shape(.02,-.17,0,.08,.34,.08,tint));
      const bubble=speechBubble(greetings[i]);
      bubble.sprite.position.set(0,1.05,0);
      keeper.add(bubble.sprite);
      bubbles.push(bubble);
      lives.push(keeperLife({root:keeper,head,arm,bubble},2.4));
      const lamp=new T.PointLight(0xff9936,2.8,3.6);
      lamp.position.set(x,1.45,z+.53);
      scene.add(lamp);
    });
    for(let i=-6;i<=6;i++){
      const y=2.43+.018*i*i;
      shape(i*.49,y,-3.5,.5,.04,.04,wood).rotation.z=i*.073;
      shape(i*.49,y-.19,-3.5,.12,.18,.12,i%2?gold:0xf4463d,true);
    }
  }
  // Lantern light pools in front of each stall and a soft beacon above it, so shops read from across the island.
  const cues=garden?landmarkCues(outdoors,[{x:-2,z:-4.2,color:0x9fe0ff},{x:2,z:-4.1,color:0xffc070}],{pool:.9,beaconHeight:3.9}):
    landmarkCues(outdoors,stalls.map(([x,z],i)=>({x:x-Math.sign(x)*1.25,z,color:[0xff8fa6,0x7ff0d8,0xa9b4ff,0xffb066][i]})),{pool:.85});
  const accents:T.Mesh[]=[];
  const insideSigns:T.Sprite[]=[];
  if(garden){
    building=room;
    for(let i=-8;i<=8;i++) shape(i*.31,-.08,0,.3,.16,5.3,i%2?0xad6450:0x99533c);
    shape(0,1.65,-2.66,5.3,3.3,.14,0xe7a192);
    for(const side of [-1,1]){
      shape(side*2.61,.64,0,.14,1.28,5.3,0xb75c5a);
      shape(side*1.32,1.74,-2.5,.42,2.15,.24,0xa9385b);
      shape(side*1.77,.37,-1.95,.8,.67,.86,0xcd5575);
      shape(side*1.77,.78,-2.24,.8,.88,.23,0xfa96a7);
    }
    shape(0,1.83,-2.54,2.42,1.58,.1,0x86e0ee);
    shape(0,1.83,-2.45,2.42,.07,.07,wood);
    shape(0,1.83,-2.45,.07,1.58,.07,wood);
    shape(0,.81,-2.41,3,.11,.32,wood);
    shape(0,.024,.46,1.87,.025,1.76,0xe15977,true);
    shape(0,.052,.46,1.63,.016,1.5,0xffb286,true);
    shape(0,.35,-1,.29,.7,.29,wood);
    shape(0,.72,-1,1.78,.14,1.04,0xe49956);
    shape(0,1,-1.1,.29,.3,.3,0xfff4da,true);
    shape(0,1.3,-1.1,.09,.08,.09,gold,true);
    for(const x of [-.55,.55]){
      shape(x,.82,-.87,.22,.034,.22,0xf0b0e4,true);
      shape(x,.93,-.87,.17,.19,.17,0xfff1de);
      shape(x,1.03,-.87,.13,.01,.13,wood);
    }
    shape(0,.024,2.13,1.38,.04,.65,0x883951);
  }
  else {
    building=room;
    for(let i=-8;i<=8;i++)shape(i*.31,-.08,0,.3,.16,5.3,i%2?0x975342:0x854739);
    shape(0,1.7,-2.65,5.3,3.4,.15,0x49365c);
    shape(0,.02,.55,2.3,.025,2.8,0xca8239);
    for(const [i,tint] of [0x982643,0x147365,0x4733a2,0xd46319].entries()){
      const rug=shape(0,.04,.55,2.15,.02,2.65,tint);
      accents.push(rug);
      for(const x of [-.42,.42]){
        const item=shape(x,.88,-1,.14,.14,.08,[gold,0x87dd4d,0x83bff3,0xf0743b][i],i!==2);
        if(i===2) item.scale.set(.32,.25,.035);
        accents.push(item);
      }
    }
    market.forEach((id,i)=>{
      const tint=["#c74262","#1aa998","#5a6bd8","#ec782d"][i];
      const sign=shopSign(SHOPS[id].name,SHOPS[id].keeper,tint);
      sign.position.set(0,2.75,-2.45);
      sign.scale.multiplyScalar(1.1);
      room.add(sign);
      insideSigns.push(sign);
    });
    shape(0,.35,-1,2,.7,.65,wood);
    shape(0,.71,-1,2.15,.09,.78,0xe9a664);
    for(const side of [-1,1]){
      const x=side*1.68;
      shape(x,1.4,-2.43,1.35,2.8,.28,wood);
      for(let n=0;n<4;n++){
        const y=.37+n*.57;
        shape(x,y,-2.1,1.44,.085,.56,0xcc8547);
        for(let j=0;j<4;j++)shape(x-.45+j*.3,y+.22,-2.07,.12,.2,.13,[0xe95365,0x65c2be,0xb582ef,gold][(n+j)%4],true);
      }
      shape(side*.77,1.03,-1,.14,.25,.14,gold,true);
      shape(side*.77,.8,-1,.24,.08,.24,wood);
    }
  }
  // Watering: a tilted can over the bed and a short shower of drops, played when the Starling waters a bed.
  const can=new T.Group(),drops:T.Mesh[]=[];
  if(garden){
    const tin=new T.MeshStandardMaterial({color:0x5f9fb3,flatShading:true});
    const body=new T.Mesh(new T.CylinderGeometry(.13,.15,.26,10),tin);
    const spout=new T.Mesh(new T.CylinderGeometry(.025,.035,.34,6),tin);
    spout.position.set(.2,.06,0);spout.rotation.z=-1;
    const handle=new T.Mesh(new T.TorusGeometry(.09,.02,5,10,Math.PI),tin);
    handle.position.set(-.04,.15,0);
    can.add(body,spout,handle);
    const drip=new T.MeshBasicMaterial({color:0x9fdcff,transparent:true,opacity:.85});
    const dropShape=new T.SphereGeometry(.028,5,4);
    for(let i=0;i<14;i++){const d=new T.Mesh(dropShape,drip);drops.push(d);can.add(d);}
    can.visible=false;
    outdoors.add(can);
  }
  let pour=-1,pourAt=0;
  const onWater=(e:Event)=>{
    const bed=beds[(e as CustomEvent<number>).detail];
    if(!bed) return;
    can.position.set(bed[0]-.25,.95,bed[1]);
    can.visible=true;pour=0;pourAt=-1;
  };
  root.addEventListener("garden-water",onWater);
  function pourFrame(t:number,motion:boolean){
    if(pour<0) return;
    if(pourAt<0) pourAt=t;
    pour=(t-pourAt)/1800;
    if(pour>=1){can.visible=false;pour=-1;return;}
    can.rotation.z=-.7*Math.min(1,pour*4)*Math.min(1,(1-pour)*5);
    drops.forEach((d,i)=>{
      const k=motion?(pour*3+i/drops.length)%1:i/drops.length;
      d.visible=pour>.15&&pour<.9;
      d.position.set(.37+.04*Math.sin(i*2.3),-.08-k*.9,.05*Math.cos(i*1.7));
    });
  }
  // Night-tinted trees, bushes and grass along the rim (trailProps.ts). Off the path, so the walk is unchanged.
  void loadPart("./" + NATURE_MODEL).then((kit) => {
    if (!alive) return;
    placeTrailProps(outdoors, kit, garden ? "garden" : "bazaar");
  }).catch(() => {});
  // Stylized foliage on the garden rim, or the medieval cottage on the bazaar lip (stagedWorld.ts).
  if(garden) void loadPart("./"+FOLIAGE_MODEL).then(source=>{
    if(!alive) return;
    placeGardenFoliage(outdoors, source);
  }).catch(()=>{});
  else void loadPart("./"+COTTAGE_LANDMARK_MODEL).then(source=>{
    if(!alive) return;
    outdoors.add(placeMedievalCottage(source));
  }).catch(()=>{});
  // Bamboo grove behind the meadow, or the timber windmill on the back of the village (sceneLandmarks.ts).
  let sails: T.AnimationMixer | null = null;
  const landmark = garden ? BAMBOO_MODEL : WINDMILL_MODEL;
  void loadPart("./" + landmark).then((source) => {
    if (!alive) return;
    if (garden) {
      outdoors.add(placeBambooGrove(source));
      return;
    }
    const rig = placeWindmillHouse(source, partClips("./" + landmark));
    sails = rig.mixer;
    outdoors.add(rig.model);
  }).catch(() => {});
  // The PR 152 air balloons drift and bob above the bazaar's harbour (leha_pu, CC-BY: credited in public/models/CREDITS.md).
  const balloons:{model:T.Group;x:number;y:number;z:number;k:number}[]=[];
  if(!garden) void loadPart("./models/bazaar/balloons.glb").then(source=>{
    if(!alive) return;
    for(const [x,y,z,w,k] of [[-4.6,3.1,-7.5,2.2,0],[4.4,3.6,-9,1.9,2.1],[.6,4.3,-12.5,1.7,4.2]]){
      const model=place(source,x,z,w,y);
      balloons.push({model,x:model.position.x,y:model.position.y,z:model.position.z,k});
    }
  }).catch(()=>{});
  const labels=garden?["Bed 1","Bed 2","Bed 3","Bed 4","Bed 5","Draw water","Enter cottage","Have tea","Outside"]:
    ["The Mint","Vines by Sage","Send it with Scout","Tidepool Trade"];
  return runWalk(root,scene,land,art,{
    ...path,title:garden?"Prosperity Gardens":"Jojo’s Bazaar",home:"Back to start",
    label:i=>garden?labels[i]:i===7?"Return to the bridges":i===6?"Talk to "+SHOPS[market[shop]].keeper:"Enter · "+labels[i],
    hint:()=>path.indoors()?(garden?"Tea table ↑ · Garden ↓":"Counter ↑ · Exit ↓"):garden?walkHow()+" · Well and cottage ↑":walkHow()+" · Walk up to a shop",
    distance:()=>!garden&&!path.indoors()?1.34:1,
    reset:()=>interior(false),
    transition(i,p){
      if(!garden){
        if(i===6) return false;
        if(i===7){
          interior(false);
          p.x=Math.sign(stalls[shop][0])*1.65;
          p.z=stalls[shop][1];
        }else{
          shop=i;
          accents.forEach((mesh,j)=>mesh.visible=Math.floor(j/3)===shop);
          keepers.forEach((sprite,j)=>sprite.visible=(sprite.userData.blob as T.Object3D).visible=j===shop);
          insideSigns.forEach((sprite,j)=>sprite.visible=j===shop);
          interior(true);
          p.x=0;p.z=1.42;
        }
        return true;
      }
      const door=COTTAGE+2;
      if(i!==COTTAGE && i!==door) return false;
      interior(i===COTTAGE);
      p.x=i===COTTAGE?0:2;
      p.z=i===COTTAGE?1.42:-3.18;
      return true;
    },
    focus:i=>garden?(i<GARDEN_PLOTS||i===WELL_SPOT?{x:beds[i][0],y:.4,z:beds[i][1]}:null):
      i===6?{x:0,y:1.25,z:-1.84}:null,
    interact:i=>interact(garden?i:shop),animate(t,motion,p,dt){
      if (sails && motion) sails.update(Math.min(dt, 0.05));
      cues.update(t,p,motion);
      for(const life of lives) life.update(t,dt,p,motion);
      if(!garden){
        // The keeper inside breathes and sways gently while you browse.
        const k=keepers[shop];
        k.position.y=1.22+(motion?.036*Math.sin(t*.003):0);
        k.material.rotation=motion?.025*Math.sin(t*.0013):0;
      }
      if(motion) for(const b of balloons){
        const s=t*.001+b.k;
        b.model.position.set(b.x+.9*Math.sin(s*.11),b.y+.18*Math.sin(s*.9),b.z+.4*Math.cos(s*.08));
        b.model.rotation.set(.04*Math.sin(s*.7),s*.05,.04*Math.cos(s*.6));
      }
      water.position.y=-.57+(motion ? .008*Math.sin(t*.002):0);
      if(motion) ocean.uniforms.time.value=(t*.001)%628.3;
      if(garden){refresh();pourFrame(t,motion);}
    },dispose(){alive=false;sails?.stopAllAction();sails=null;cues.dispose();bubbles.forEach(b=>b.dispose());root.removeEventListener("garden-water",onWater);for(const k of keepers){k.material.map?.dispose();k.material.dispose();}}
  });
}
