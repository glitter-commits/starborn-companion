import {campRoute, destinations, seat} from "./campRoute";
import {nightSound} from "./campHands";
import * as T from "three";
import { loadPart } from "../room/gltfParts";
import { placeTrailProps } from "./trailDressing";
import { NATURE_MODEL } from "./trailProps";
import { campGems, GEM_INDEX } from "./campGems";
import { wearableSprite } from "../room/spriteArt";
import { robedSprite } from "./robes";
import { CAMP_MODEL, CLIMB_CRYSTALS, CRYSTAL_MODEL } from "./camp";
import { AGATE_MODEL, placeBandedAgate, placeCrystalPack } from "./stagedWorld";
import { elevation, nearby, stops, trailStart, walkStep } from "./campPath";
import { landmarkCues } from "./landmarks";
import { runWalk } from "./runWalk";
import { walkHow } from "./walkHint";
import { MOODS, applyMood, shadeForShadows } from "./atmosphere";
import { CLIMB_SPOTS, crystalClusters, groundHeight, nightSky, smokePlume, surroundings } from "./campTerrain";

/** Inside the tent: an open-fronted A-frame far from the ledge, so the trail camera looks in through the flap. */
export const TENT_ROOM = { x: 0, z: 20, halfWidth: 1.45, back: 18.75, front: 21.3 };
function tentRoom(): T.Group {
  const room = new T.Group();
  room.position.set(TENT_ROOM.x, 0, TENT_ROOM.z);
  // Walls show only their inside faces, so the trail camera above sees in like a dollhouse; the back wall faces in.
  const canvas = new T.MeshStandardMaterial({ color: 0xff7a22, emissive: 0x5a1f00, emissiveIntensity: .35, side: T.BackSide });
  const backCanvas = new T.MeshStandardMaterial({ color: 0xff8a33, emissive: 0x5a1f00, emissiveIntensity: .35 });
  const pole = new T.MeshStandardMaterial({ color: 0x3a2a24 });
  const half = 1.9, rise = 2.3, depth = 3.2;
  for (const side of [-1, 1]) {
    const wall = new T.Mesh(new T.PlaneGeometry(Math.hypot(half, rise), depth), canvas);
    wall.rotation.x = -Math.PI / 2;
    wall.rotateOnWorldAxis(new T.Vector3(0, 0, 1), -side * Math.atan2(rise, half));
    wall.position.set(side * half / 2, rise / 2, 0);
    room.add(wall);
  }
  const backShape = new T.Shape([new T.Vector2(-half, 0), new T.Vector2(half, 0), new T.Vector2(0, rise)]);
  const back = new T.Mesh(new T.ShapeGeometry(backShape), backCanvas);
  back.position.z = -depth / 2;
  room.add(back);
  const ridge = new T.Mesh(new T.CylinderGeometry(.04, .04, depth), pole);
  ridge.rotation.x = Math.PI / 2;
  ridge.position.y = rise;
  room.add(ridge);
  for (const side of [-1, 1]) for (const z of [-depth / 2]) {
    const edge = new T.Mesh(new T.CylinderGeometry(.035, .035, Math.hypot(half, rise)), pole);
    edge.position.set(side * half / 2, rise / 2, z);
    edge.rotation.z = side * Math.atan2(half, rise);
    room.add(edge);
  }
  const floor = new T.Mesh(new T.PlaneGeometry(half * 2, depth), new T.MeshStandardMaterial({ color: 0x6b4a32 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = .01;
  room.add(floor);
  const box = (w: number, h: number, d: number, colour: number, x: number, y: number, z: number) => {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshStandardMaterial({ color: colour }));
    m.position.set(x, y, z);
    room.add(m);
    return m;
  };
  const bag = new T.Mesh(new T.CylinderGeometry(.3, .3, 1.9, 12), new T.MeshStandardMaterial({ color: 0x2f8fb3 }));
  bag.rotation.x = Math.PI / 2;
  bag.scale.set(1, 1, .5);
  bag.position.set(.6, .16, -.1);
  room.add(bag);
  box(.55, .14, .4, 0xf2e6d8, .6, .2, -1.15);
  box(.42, .55, .26, 0x4b2d77, -.95, .28, -1.2);
  box(.6, .38, .4, 0x5a2e1c, -.85, .19, -.45);
  const glass = new T.Mesh(new T.SphereGeometry(.12, 12, 8), new T.MeshBasicMaterial({ color: 0xffd27a }));
  glass.position.set(-.3, .14, -1.3);
  room.add(glass);
  const lantern = new T.PointLight(0xffc070, 5, 6, 1.4);
  lantern.position.set(-.3, 1, -1);
  room.add(lantern);
  room.visible = false;
  return room;
}

function terrain(scene: T.Scene) {
  const land = new T.Group();
  scene.add(land);
  land.add(...surroundings());
  const verts:number[] = [], colours:number[] = [];
  const rings = [2.2,2.38,3,4,5,6,7,7.55];
  function point(r:number,i:number) {
    const a = Math.PI*i/24;
    const x = 4+r*Math.sin(a), z = -7+r*Math.cos(a);
    return [x,r===2.2 ? 2.47 : elevation(x,z),z];
  }
  for (let j=1;j<rings.length;j++) for(let i=0;i<48;i++) {
    const a=point(rings[j-1],i), b=point(rings[j],i);
    const c=point(rings[j],i+1), d=point(rings[j-1],i+1);
    verts.push(...a,...b,...c,...a,...c,...d);
    // Glowing rim, then scorched rock that cools from rust to dark basalt down the slope.
    const tint=j===1 ? new T.Color(0xe9572c) : j===2 ? new T.Color(0xa8503c) : new T.Color(0xa04a38).lerp(new T.Color(0x3e2c3a),(j-3)/(rings.length-4));
    const gully=j>2 && i%6<2 ? .72 : 1;
    for(let k=0;k<6;k++) colours.push(...tint.clone().multiplyScalar(gully*(.8+.25*Math.cos(i*37+j*12+k))).toArray());
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(verts,3));
  geo.setAttribute("color",new T.Float32BufferAttribute(colours,3));
  geo.computeVertexNormals();
  land.add(new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,flatShading:true})));
  const lava=new T.Mesh(new T.CircleGeometry(2.24,48),new T.ShaderMaterial({
    uniforms:{ time:{value:0} },
    vertexShader:`varying vec2 v;
      void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`varying vec2 v;
      uniform float time;
      void main(){
        vec2 p=v*18.;
        p+=.68*sin(p.yx*1.6+time)+.23*sin(p.yx*4.-time);
        float vein=abs(sin(p.x+time)+sin(p.y-time*.7)+.4*sin(p.x+p.y));
        float heat=exp(-vein*3.)+smoothstep(.42,.50,length(v-.5));
        vec3 colour=mix(vec3(.37,.027,.013),vec3(1.,.24,.015),min(1.,heat*3.));
        gl_FragColor=vec4(mix(colour,vec3(1.,.91,.35),smoothstep(.48,1.2,heat)),1.);
      }`,
  }));
  lava.rotation.x=-Math.PI/2;
  lava.position.set(4,2.52,-7);
  land.add(lava);
  const stone=new T.IcosahedronGeometry(1);
  const glow=new T.MeshBasicMaterial({color:0xffce71});
  function ember(x:number,y:number,z:number,size:number) {
    const m=new T.Mesh(stone,glow);
    m.position.set(x,y,z);
    m.scale.set(size,size*.52,size);
    land.add(m);
  }
  for(let i=0;i<40;i++) ember(4+Math.sin(i*9)*i/20,2.53,-7+Math.cos(i*9)*i/20,.04+.05*Math.sin(i)**2);
  for(let i=0;i<13;i++) {
    const z=3-i*.58;
    for(const x of [3.52,4.47]) ember(x,elevation(x,z)+.04,z,.075);
  }
  for(let i=0;i<82;i++){
    const z=-.1-i*.048;
    const x=4.92+.12*Math.sin(z*4);
    ember(x,elevation(x,z)+.03,z,.135);
  }
  const stick=new T.Mesh(new T.CylinderGeometry(.025,.025,1),new T.MeshBasicMaterial({color:0xa75c31}));
  stick.position.set(4.59,1.08,-1.45);
  stick.rotation.z=-1;
  const sweet=new T.Mesh(new T.CylinderGeometry(.12,.12,.23),new T.MeshStandardMaterial({color:0xffefd4}));
  sweet.position.set(5,1.34,-1.45);
  sweet.rotation.z=-1;
  land.add(stick,sweet);
  return {land,lava,sweet};
}

export async function openWalk(root: HTMLElement, look:{moon:number;sun:number;robe?:string|null}={moon:11,sun:8}, blocks:HTMLElement[]) {
  const [camp, gems, art, pack] = await Promise.all([
    loadPart("./"+CAMP_MODEL), loadPart("./"+CRYSTAL_MODEL),
    wearableSprite(look.moon,"standing",look.sun).then(art=>robedSprite(art,look.robe)),
    loadPart("./"+CLIMB_CRYSTALS).catch(()=>null),
  ]);
  if(!root.isConnected) return () => {};
  const scene=new T.Scene();
  const sky=nightSky();
  // Sun, sky bounce and rim light, with fog in the night dome's horizon colour (atmosphere.ts). The dome is the volcano's own.
  applyMood(scene,MOODS.camp,{dome:false});
  scene.add(sky);
  const {land,lava,sweet}=terrain(scene);
  if(pack){
    const clusters=crystalClusters(pack);
    CLIMB_SPOTS.forEach((spot,i)=>{
      const set=clusters.get(spot.colour);
      if(!set) return;
      const c=set.clone();
      c.scale.setScalar(spot.size);
      c.rotation.y=i*1.9;
      c.position.set(spot.x,Math.max(elevation(spot.x,spot.z),groundHeight(spot.x,spot.z))-.02,spot.z);
      land.add(c);
    });
  }
  const smoke=smokePlume();
  land.add(...smoke.puffs);
  const crystal=placeCrystalPack(gems,.01);
  const fire=new T.PointLight(0xff862e,4,4);
  fire.position.set(-1.16,.2,1.2);
  const magma=new T.PointLight(0xff6024,24,6);
  magma.position.set(4,4,-7);
  const outside=new T.Group();
  outside.add(camp.clone(),crystal);
  const room=tentRoom();
  room.userData.shadow=false; // the tent's own canvas must not shade the snug inside
  land.add(room);
  scene.add(outside,fire,magma);
  const pool=new T.Mesh(new T.CircleGeometry(.68,32),new T.MeshStandardMaterial({color:0x398b99,roughness:.18,emissive:0x123855}));
  pool.rotation.x=-Math.PI/2;
  pool.position.set(-2.75,.02,3.48);
  pool.scale.y=.64;
  const log=new T.Mesh(new T.CylinderGeometry(.14,.17,1.12,12),new T.MeshStandardMaterial({color:0x975634}));
  log.rotation.z=Math.PI/2;
  log.position.set(seat.x,.15,seat.z+.3);
  outside.add(pool,log);
  const sparks=Array.from({length:12},()=>{
    const spark=new T.Mesh(new T.IcosahedronGeometry(.016),new T.MeshBasicMaterial({color:0xffbf5f}));
    outside.add(spark);
    return spark;
  });
  const rest=document.createElement("div");
  rest.textContent="Tidepool · Rest on the log and watch the last embers drift out over the water.";
  const sound=nightSound();
  const marshmallow=blocks[1].querySelector<HTMLElement>(".camp-hold");
  const onVisibility=()=>{ if(document.hidden) sound.stop(); };
  document.addEventListener("visibilitychange",onVisibility);
  const tools=document.createElement("div");
  tools.className="camp-tools";
  shadeForShadows(outside);
  // Walking into the tent: indices 5 (Inventory, at the back) and 6 (the flap) exist only inside.
  let inside=false;
  const setInside=(value:boolean)=>{
    inside=value;
    tools.hidden=value;
    if(value) sound.stop();
    room.visible=value;
    outside.visible=!value;
    land.children.forEach(child=>{ if(child!==room) child.visible=!value; });
  };
  const R=TENT_ROOM;
  const gemHunt=await campGems(land,elevation);
  // Lantern pools and beacons over the camp's landmarks (landmarks.ts), so the trail's stops read from afar.
  const cues=landmarkCues(outside,stops.slice(0,4).map(s=>({x:s.x,z:s.z,y:elevation(s.x,s.z),color:0xff9a4a})),{pool:.7,beaconHeight:2.6});
  let open=true;
  // A small night grove on the ash plain, off the ledge and the lava (trailProps.ts).
  void loadPart("./"+NATURE_MODEL).then(kit=>{
    if(!open) return;
    placeTrailProps(land, kit, "camp", groundHeight);
  }).catch(()=>{});
  // Banded agate keepsake centrepiece beside the crystal pack (stagedWorld.ts).
  void loadPart("./"+AGATE_MODEL).then(source=>{
    if(!open) return;
    outside.add(placeBandedAgate(source,.01));
  }).catch(()=>{});
  return runWalk(root,scene,land,art,{
    navigation:{
      route:(p,end)=>inside?[]:campRoute(p,end),
      controls(go){
        ["Fire","Tent","Toast","Lookout","Tidepool"].forEach((label,i)=>{
          const btn=document.createElement("button");
          btn.textContent=label;
          btn.onclick=()=>go(destinations[i]);
          tools.append(btn);
        });
        tools.append(sound.button);
        return tools;
      }
    },
    fx:{mote:0xffb27a,dust:0x8a7680},
    title:"Mount Basquiat", home:"Back to tent", start:trailStart,
    nearby:p=>inside ? (p.z<R.back+.75 ? 5 : p.z>R.front-.35 ? 6 : -1) : Math.hypot(p.x-seat.x,p.z-seat.z)<.52 ? 7 : (gemHunt?.nearby(p) ?? -1)>=0 ? gemHunt!.nearby(p) : nearby(p),
    elevation:(x,z)=>inside ? 0 : elevation(x,z),
    walkStep:(p,dx,dz,dt)=>{
      if(!inside) return walkStep(p,dx,dz,dt);
      const k=Math.min(.06,Math.max(0,dt))*1.6/Math.max(1,Math.hypot(dx,dz));
      return { x:Math.min(R.x+R.halfWidth-.3,Math.max(R.x-R.halfWidth+.3,p.x+dx*k)), z:Math.min(R.front,Math.max(R.back,p.z+dz*k)) };
    },
    label:i=>i===7?"Rest by the tidepool":i>=GEM_INDEX?gemHunt!.label(i):i===0&&blocks[0].dataset.lit!=="true"?"Stoke fire":i===2&&blocks[2].dataset.ready==="true"?"Crack crystal":
      i===4?"Go inside the tent":i===5?"Open the Inventory":i===6?"Step back outside":stops[i].label,
    hint:({x,z})=>gemHunt?.hint() ?? (inside?"Snug in the tent · Inventory ↑ · Outside ↓":z<0?"Follow the glowing stones to the rim":x>3.5?"↑ Climb to the crater":(walkHow()==="Drag to walk"?"Tap to walk":"Tap to walk · Drag or WASD")+" · Trail →"),
    reset:()=>setInside(false),
    transition(i,p){
      if(i>=GEM_INDEX) return gemHunt?.pick(i) ?? false;
      if(i!==4 && i!==6) return false;
      setInside(i===4);
      p.x=i===4?R.x:stops[4].x;
      p.z=i===4?R.front-.6:stops[4].z+.5;
      return true;
    },
    focus:i=>i<4&&!inside?{x:stops[i].x,y:elevation(stops[i].x,stops[i].z)+.4,z:stops[i].z}:null,
    animate(t,motion,p){
    const roast=marshmallow?.dataset.roast ?? blocks[1].dataset.toast;
    sweet.material.color.setHex(roast==="golden"?0xe99e45:roast==="charcoal"?0x42231e:0xffefd4);
    sparks.forEach((spark,i)=>{
      const age=(t*.00063+i*.37)%1;
      spark.visible=motion && blocks[0].dataset.lit==="true";
      spark.position.set(-1.16+.15*Math.sin(i+age*4),.32+age*.85,1.2+.14*Math.cos(i));
      spark.scale.setScalar(1-age);
    });
    cues.update(t,p,motion);
    lava.material.uniforms.time.value=motion ? t*.00028 : 0;
    if(motion) smoke.update(t);
    fire.intensity=(blocks[0].dataset.lit==="true"?6:1)+(motion ? .5*Math.sin(t*.011) : 0);
    },
    interact(i){
      if(i===7) return [rest];
      if(i===2) blocks[i].querySelector("button")?.click();
      return [blocks[i===5 ? 4 : i]];
    },
    dispose:()=>{ document.removeEventListener("visibilitychange",onVisibility); sound.stop(); open=false; cues.dispose(); sky.geometry.dispose(); sky.material.dispose(); smoke.dispose(); }
  });
}
