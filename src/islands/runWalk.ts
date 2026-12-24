import * as T from "three";
import type { Position } from "./campPath";
import { buildWalker, tonesFromArt, turnToward, walker3dOn } from "./walker3d";
import { rigOf, shadeForShadows, skyReflections } from "./atmosphere";
import { INVENTORY_COUNT_EVENT, inventoryCount, requestInventory } from "./pickupPing";
import { contactTexture, dustPuffs, glowPipeline, motes, windSway } from "./walkFx";
import { frameWatchdog, glowFor, loadQuality, pixelRatio, startTier, TIERS, type Step } from "./graphicsQuality";
import { ambientStart, ambientStop, sfxStep, sfxWhoosh } from "../sfx";
import { biomeShift, constellation } from "./biomes";
import { skyCycle, skyNow } from "./skyCycle";
import { FRAME_SECONDS, easeOut, framePose, type Point } from "./landmarks";
import "./campWalk.css";
import { loadPart, useRenderer } from "../room/gltfParts";
import { SKYBOX_MODEL, hideFallbackSky, placeSkybox } from "./stagedWorld";
import { clampZoom, photoMode } from "./photoMode";
import { stampPlace } from "./postcards";

export interface Trail {
  navigation?: {
    route:(start:Position,end:Position)=>Position[];
    controls:(go:(target:Position)=>void)=>HTMLElement;
  };
  title:string;
  home:string;
  start:Position;
  nearby:(p:Position)=>number;
  elevation:(x:number,z:number)=>number;
  walkStep:(p:Position,dx:number,dz:number,dt:number)=>Position;
  label:(i:number)=>string;
  hint:(p:Position)=>string;
  distance?:()=>number;
  /** Called every frame; p is the Starling's spot on the ground and dt the frame time in seconds. */
  animate?:(t:number,motion:boolean,p:Position,dt:number)=>void;
  /** The point to frame with the Starling when spot i opens (a shopkeeper, a landmark), or null to keep the chase camera. */
  focus?:(i:number)=>Point|null;
  transition?:(i:number,p:Position)=>boolean;
  reset?:()=>void;
  interact:(i:number)=>HTMLElement[];
  /** Colours for the floating motes and the footstep dust (walkFx.ts). */
  fx?:{mote?:number;dust?:number};
  dispose?:()=>void;
}
export function runWalk(root:HTMLElement,scene:T.Scene,land:T.Group,art:HTMLCanvasElement,trail:Trail){
  const {start:trailStart,nearby,elevation,walkStep}=trail;
  // Graphics quality (graphicsQuality.ts): Low / Medium / High, or Auto, which starts by phone and steps down if it struggles.
  const auto=loadQuality()==="auto";
  const tier=startTier();
  const spec=TIERS[tier];
  const renderer=new T.WebGLRenderer({antialias:spec.antialias});
  renderer.setPixelRatio(pixelRatio(tier));
  useRenderer(renderer);
  // Soft sun shadows when the walk set up a light rig (atmosphere.ts). Switched off below if the phone struggles.
  const rig=rigOf(scene);
  if(rig){
    if(spec.shadow) rig.sun.shadow.mapSize.set(spec.shadow,spec.shadow);
    else rig.sun.castShadow=false;
  }
  renderer.shadowMap.enabled=!!rig&&spec.shadow>0;
  renderer.shadowMap.type=T.PCFShadowMap;
  const camera=new T.PerspectiveCamera(51,1,.05,55);
  // A soft contact blob under the feet; lighter when the sun also casts a real shadow.
  // Feathered at the edge (walkFx.ts) so the Starling looks planted on slopes rather than standing on a coin.
  const shadow=new T.Mesh(new T.CircleGeometry(.36,22),new T.MeshBasicMaterial({map:contactTexture(),transparent:true,depthWrite:false,opacity:rig&&spec.shadow?.62:.78}));
  land.add(shadow);
  // The Starling: the painted sprite, or the jointed 3D figure when the switch in walker3d.ts is on.
  const hero=walker3dOn()?buildWalker(tonesFromArt(art)):null;
  let texture:T.CanvasTexture|undefined, sprite:T.Sprite|undefined;
  const overlay=new T.Scene();
  let caster:T.Mesh|undefined;
  if(hero){
    scene.add(hero.group);
    hero.group.traverse(o=>{ if(o instanceof T.Mesh) o.castShadow=true; });
  }
  else{
    texture=new T.CanvasTexture(art);
    texture.colorSpace=T.SRGBColorSpace;
    sprite=new T.Sprite(new T.SpriteMaterial({map:texture,transparent:true,depthWrite:false}));
    sprite.material.depthTest=false;
    sprite.renderOrder=10;
    sprite.center.set(.5,0);
    sprite.scale.set(1.14*art.width/art.height,1.14,1);
    // Drawn in its own pass after the glow, so bloom and tone mapping never change the painted Starling.
    sprite.material.toneMapped=false;
    overlay.add(sprite);
    if(rig&&spec.shadow){
      // The painted sprite cannot cast a shadow itself, so an unseen card cut to its outline casts it for it.
      const w=sprite.scale.x,h=sprite.scale.y;
      caster=new T.Mesh(new T.PlaneGeometry(w,h).translate(0,h/2,0),new T.MeshBasicMaterial({colorWrite:false,depthWrite:false,side:T.DoubleSide}));
      caster.customDepthMaterial=new T.MeshDepthMaterial({map:texture,alphaTest:.5,depthPacking:T.RGBADepthPacking});
      caster.castShadow=true;
      scene.add(caster);
    }
  }
  shadeForShadows(land);
  const sky=rig?skyReflections(renderer,scene,rig.mood):null;
  const motion=!matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Glow and richer colours (bloom + ACES), wind in the leaves, floating motes and footstep dust (walkFx.ts).
  let glow=glowFor(tier)?glowPipeline(renderer,scene,camera,{samples:spec.samples}):null;
  const windTime={value:0};
  const wind=motion?windSway(windTime):null;
  // The island's biome (biomes.ts): its own particles, its constellation at twilight, and a short ease from the last island's light.
  const biome=rig?.mood.biome;
  const fewer=spec.particles<1;
  const air=motion?(biome?motes(biome.particles.colour,fewer,biome.particles):motes(trail.fx?.mote??0xfff1c4,fewer)):null;
  // Low draws only part of the (already halved) set; Auto can halve it again (thin, below).
  const moteTotal=air?air.points.geometry.getAttribute("position").count:0;
  const thin=(share:number)=>air?.points.geometry.setDrawRange(0,Math.max(8,Math.round(moteTotal*share)));
  if(spec.particles<.5) thin(spec.particles*2);
  // Day/night and weather (skyCycle.ts): the constellation also comes out on daytime islands once it is twilight or night.
  const starry=Math.max(biome?.night??0,rig?skyNow().look.stars:0);
  const stars=biome&&rig.mood.sign&&starry>.3?constellation(rig.mood.sign,starry):null;
  if(stars) scene.add(stars.group);
  let shift=biome&&motion?biomeShift(scene,rig,biome):null;
  const cycle=rig?skyCycle(scene,rig,{glow:()=>glow,motion,particles:spec.particles}):null;
  if(air) scene.add(air.points);
  const dust=motion?dustPuffs(trail.fx?.dust??0xd9c6a5):null;
  if(dust) scene.add(dust.group);
  let footfall=0, heard=0, frames=0;
  const begun=performance.now();
  /** Auto only: for the first 10 seconds, step heavy effects down one at a time while most frames run under ~30 FPS. */
  const watchdog=auto?frameWatchdog([
    ...(glow?[]:["bloom" as const]),
    ...(renderer.getPixelRatio()>1.01?[]:["pixels" as const]),
    ...(renderer.shadowMap.enabled&&spec.shadow>512?[]:["shadowSize" as const]),
    ...(renderer.shadowMap.enabled?[]:["shadows" as const]),
    ...(air?[]:["particles" as const]),
  ]):null;
  function relight(){ scene.traverse(o=>{ if(o instanceof T.Mesh) for(const m of [o.material].flat()) m.needsUpdate=true; }); }
  function stepDown(step:Step){
    if(step==="bloom"){
      glow?.dispose();
      glow=null;
      relight();
    }else if(step==="pixels"){
      // One notch sharper-to-softer (2 -> 1.5 -> ... never below 1). The canvas keeps its CSS size, so nothing jumps.
      renderer.setPixelRatio(Math.max(1,renderer.getPixelRatio()*.75));
      renderer.setSize(dialog.clientWidth||1,dialog.clientHeight||1,false);
    }else if(step==="shadowSize"&&rig){
      rig.sun.shadow.mapSize.set(512,512);
      rig.sun.shadow.map?.dispose();
      rig.sun.shadow.map=null;
    }else if(step==="shadows"&&rig){
      renderer.shadowMap.enabled=false;
      rig.sun.castShadow=false;
      shadow.material.opacity=.72;
      if(caster) caster.visible=false;
      relight();
    }else if(step==="particles"){
      thin(.5*Math.min(1,spec.particles*2));
    }
    dialog.dataset.quality=(dialog.dataset.quality?dialog.dataset.quality+" ":"")+"-"+step;
  }
  function watchSpeed(t:number,dt:number){
    const step=watchdog?.sample(t-begun,dt*1000);
    if(step) stepDown(step);
  }
  let facing=0, stride=0, phase=0, lean=0, tilt=0, tiltGoal=0, orbit=0;
  // Discovery framing (20/12/2026): eases the camera over 0.4 s to frame the Starling with the shop or landmark, then back.
  let framing:{spot:Point;goal:number}|null=null, frameK=0;
  const chasePos=new T.Vector3(), chaseLook=new T.Vector3(), framedPos=new T.Vector3(), framedLook=new T.Vector3();
  const dialog=document.createElement("dialog");
  dialog.className="camp-walk";
  dialog.setAttribute("aria-label",trail.title);
  dialog.dataset.tier=tier;
  dialog.innerHTML='<header><button>Back to tent</button><button>Leave trail</button></header><footer><span></span><button></button></footer><section hidden><button class="walk-on">Keep walking ↩</button></section><div class="walk-stick" aria-hidden="true"><i></i></div><button class="walk-look" aria-pressed="false">Look up ⬆</button>';
  const [home,exit,use,back,look]=dialog.querySelectorAll("button");
  // An Inventory bag button on every walk (20/12/2026, Ruby picked option C): opens the same Inventory pop-up over the walk.
  const bag=document.createElement("button");
  bag.className="walk-bag";
  bag.innerHTML='<img src="./icons/phone/bag.svg" alt="" width="22" height="22">Inventory<b class="walk-bag-count"></b>';
  const bagCount=bag.querySelector("b")!;
  const showCount=()=>{ const n=inventoryCount(); bagCount.textContent=n>99?"99+":String(n); bagCount.hidden=n===0; bag.setAttribute("aria-label",n?"Open your Inventory, "+n+" things":"Open your Inventory"); };
  showCount();
  document.addEventListener(INVENTORY_COUNT_EVENT,showCount);
  dialog.addEventListener("close",()=>document.removeEventListener(INVENTORY_COUNT_EVENT,showCount));
  bag.onclick=()=>{ stop(); requestInventory(); };
  exit.before(bag);
  // Photo Mode (20/12/2026): hide the HUD, orbit and zoom round the Starling, snap a postcard for Scout's scrapbook.
  let grab:((frame:HTMLCanvasElement)=>void)|undefined, pinch:{d:number;z:number}|undefined;
  const touches=new Map<number,{x:number;y:number}>();
  const photo=photoMode({
    dialog, canvas:renderer.domElement, place:stampPlace(trail.title,rig?.mood.sign),
    toggled:on=>{ stop(); gaze=undefined; touches.clear(); pinch=undefined; if(on) photo.setZoom(1); },
    grab:use=>{ grab=use; },
  });
  bag.before(photo.open);
  home.textContent=trail.home;
  // The footer hint (not the first span: the Photo button in the header has its own 📷 span).
  const hint=dialog.querySelector("footer > span")!;
  // Storybook observatory (20/12/2026): the "Pick up opal" prompt floats over the Starling as a badge with a pulsing
  // ring, instead of a button stuck to the bottom of the screen. It stays clear of the stick and Look up thumb zones.
  use.className="walk-badge";
  use.innerHTML='<i class="walk-badge-ring" aria-hidden="true"></i><kbd aria-hidden="true">E</kbd><b></b>';
  const useText=use.querySelector("b")!;
  dialog.append(use);
  const head=new T.Vector3();
  const panel=dialog.querySelector("section")!;
  const canvas=renderer.domElement;
  dialog.prepend(canvas);
  root.append(dialog);
  dialog.showModal();
  // A quiet breeze and distant waves for as long as the walk is open (sfx.ts).
  if(!trail.navigation) ambientStart();
  let p=trailStart, last=performance.now(), frame=0, ended=false;
  // Cosmic night sky and planets (stagedWorld.ts). The walk's own dome stays up until this arrives, and stays if the file cannot load.
  void loadPart("./"+SKYBOX_MODEL).then(source=>{
    if(ended) return;
    scene.add(placeSkybox(source));
    hideFallbackSky(scene);
  }).catch(()=>{});
  const keys=new Set<string>();
  let drag:{x:number;z:number;id:number}|undefined, dx=0,dz=0;
  let path:Position[]=[];
  const go=(target:Position)=>{ path=trail.navigation?.route(p,target)??[]; };
  const controls=trail.navigation?.controls(go);
  if(controls) dialog.append(controls);
  let tap: {id:number;x:number;y:number}|undefined;
  function stop(){ path=[]; drag=undefined; dx=dz=0; keys.clear(); }
  // Free look: hold the right mouse button (or drag on the right half of a touch screen) to swing the camera round and up.
  let gaze:{x:number;y:number;id:number}|undefined;
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    if(photo.state.on){
      touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(touches.size===2){ const [a,b]=[...touches.values()]; pinch={d:Math.hypot(a.x-b.x,a.y-b.y)||1,z:photo.state.zoom}; gaze=undefined; }
      else gaze={x:e.clientX,y:e.clientY,id:e.pointerId};
      return;
    }
    if(trail.navigation && e.button===0) tap={id:e.pointerId,x:e.clientX,y:e.clientY};
    if(e.button===2 || (e.pointerType==="touch" && e.clientX>canvas.getBoundingClientRect().width/2)){
      gaze={x:e.clientX,y:e.clientY,id:e.pointerId};
      return;
    }
    drag={x:e.clientX,z:e.clientY,id:e.pointerId};
  };
  canvas.onpointermove=e=>{
    if(tap && Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>8) tap=undefined;
    if(photo.state.on && touches.has(e.pointerId)){
      touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(pinch&&touches.size>=2){ const [a,b]=[...touches.values()]; photo.setZoom(pinch.z*pinch.d/(Math.hypot(a.x-b.x,a.y-b.y)||1)); return; }
    }
    if(gaze?.id===e.pointerId){
      orbit-=(e.clientX-gaze.x)*.008;
      setTilt(tiltGoal-(e.clientY-gaze.y)*.006,true);
      gaze.x=e.clientX; gaze.y=e.clientY;
      return;
    }
    if(drag?.id!==e.pointerId) return;
    dx=(e.clientX-drag.x)/40;
    dz=(e.clientY-drag.z)/40;
  };
  // An on-screen joystick: push the knob the way you want to walk. Drag and WASD still work.
  const stick=dialog.querySelector<HTMLElement>(".walk-stick")!,knob=stick.firstElementChild as HTMLElement;
  const steer=(e:PointerEvent)=>{
    const r=stick.getBoundingClientRect(),max=r.width/2;
    let x=e.clientX-r.left-max,y=e.clientY-r.top-max;
    const len=Math.hypot(x,y);
    if(len>max){x*=max/len;y*=max/len;}
    knob.style.transform=`translate(${x}px,${y}px)`;
    dx=x/max*1.4;dz=y/max*1.4;
  };
  stick.onpointerdown=e=>{stick.setPointerCapture(e.pointerId);drag=undefined;steer(e);};
  stick.onpointermove=e=>{if(stick.hasPointerCapture(e.pointerId)) steer(e);};
  stick.onpointerup=stick.onpointercancel=stick.onlostpointercapture=()=>{knob.style.transform="";stop();};
  const release=(e:PointerEvent)=>{ touches.delete(e.pointerId); if(touches.size<2) pinch=undefined; if(gaze?.id===e.pointerId) gaze=undefined; else stop(); };
  canvas.onpointercancel=canvas.onlostpointercapture=e=>{
    if(tap?.id===e.pointerId) tap=undefined;
    if(gaze?.id===e.pointerId||drag?.id===e.pointerId||touches.has(e.pointerId)) release(e);
  };
  canvas.onpointerup=e=>{
    release(e);
    if(tap?.id!==e.pointerId || restore || photo.state.on) return;
    tap=undefined;
    const r=canvas.getBoundingClientRect(), ray=new T.Raycaster();
    ray.setFromCamera(new T.Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height),camera);
    const hit=new T.Vector3();
    for(let d=.1;d<28;d+=.035){
      ray.ray.at(d,hit);
      if(hit.y<=elevation(hit.x,hit.z)){go({x:hit.x,z:hit.z});break;}
    }
  };
  window.addEventListener("blur",stop);
  // Look up: tilt the camera to gaze up the volcano (or at the sky on other walks). The button flips it, the mouse wheel fine-tunes it.
  const setTilt=(v:number,now=false)=>{
    tiltGoal=Math.min(1,Math.max(0,v));
    if(now) tilt=tiltGoal;
    const up=tiltGoal>.5;
    look.textContent=up?"Look down ⬇":"Look up ⬆";
    look.setAttribute("aria-pressed",String(up));
  };
  look.onclick=()=>setTilt(tiltGoal>.5?0:1);
  canvas.addEventListener("wheel",e=>{e.preventDefault();if(photo.state.on) photo.setZoom(photo.state.zoom*(1+e.deltaY/800));else setTilt(tiltGoal-e.deltaY/600);},{passive:false});
  home.onclick=()=>{ stop(); orbit=0; trail.reset?.(); p={...trailStart}; };
  let restore:(()=>void)|undefined;
  function resume(){
    if(framing) framing.goal=0;
    dialog.removeAttribute("data-framed");
    restore?.();
    restore=undefined;
    panel.hidden=true;
    dialog.removeAttribute("data-busy");
    exit.focus();
  }
  back.onclick=resume;
  use.onclick=()=>{
    const i=nearby(p);
    if(i<0 || restore) return;
    stop();
    if(trail.transition?.(i,p)) { sfxWhoosh(); exit.focus({preventScroll:true}); return; }
    const spot=trail.focus?.(i)??null;
    if(spot){ framing={spot,goal:1}; dialog.dataset.framed="true"; }
    const boxes=trail.interact(i);
    const anchors=boxes.map(box=>{
      const anchor=document.createComment("activity");
      box.before(anchor);
      return anchor;
    });
    panel.prepend(...boxes);
    panel.scrollTop=0;
    restore=()=>anchors.forEach((anchor,j)=>{
      if(anchor.parentNode) anchor.replaceWith(boxes[j]);
      else boxes[j].remove();
    });
    dialog.dataset.busy="true";
    panel.hidden=false;
    (panel.querySelector<HTMLButtonElement>("button:not(:disabled)")??back).focus({preventScroll:true});
  };
  dialog.onkeydown=e=>{
    if(e.key==="Escape" && !dialog.querySelector("dialog[open]")){
      e.preventDefault();
      e.stopPropagation();
      if(!e.repeat) {
        if(photo.state.on) photo.toggle(false);
        else if(restore) resume();
        else close();
      }
      return;
    }
    if(restore) return;
    const key=e.key.toLowerCase();
    if(key==="e" && !e.repeat) use.click();
    if(key==="q" && !e.repeat) look.click();
    if(key==="p" && !e.repeat) photo.toggle(!photo.state.on);
    if(photo.state.on){
      if(key===" " && !e.repeat){ e.preventDefault(); dialog.querySelector<HTMLButtonElement>(".walk-photo-snap")?.click(); }
      return;
    }
    if(["w","a","s","d","arrowup","arrowdown","arrowleft","arrowright"].includes(key)){
      e.preventDefault();
      keys.add(key);
    }
  };
  dialog.onkeyup=e=>keys.delete(e.key.toLowerCase());
  const held=(a:string,b:string)=>Number(keys.has(a)||keys.has(b));
  const size=new ResizeObserver(()=>{
    const w=dialog.clientWidth,h=dialog.clientHeight;
    if(!w||!h) return;
    renderer.setSize(w,h,false);
    glow?.setSize(w,h);
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
  });
  size.observe(dialog);
  function close(){
    if(ended) return;
    ended=true;
    restore?.();
    cancelAnimationFrame(frame);
    ambientStop();
    size.disconnect();
    window.removeEventListener("blur",stop);
    dialog.close();
    dialog.remove();
    // Resource cleanup (20/12/2026): the walk's own helpers first, then every mesh, line and point cloud left in the
    // scene and the sprite pass (geometry, materials and their textures), so nothing stays on the GPU between islands.
    hero?.dispose();
    caster?.customDepthMaterial?.dispose();
    sky?.dispose();
    rig?.dispose();
    texture?.dispose();
    trail.dispose?.();
    glow?.dispose();
    glow=null;
    wind?.dispose();
    air?.dispose();
    dust?.dispose();
    stars?.dispose();
    cycle?.dispose();
    freeScene(scene);
    freeScene(overlay);
    renderer.dispose();
    // Hand the WebGL context back now instead of whenever the garbage collector gets round to it: phones only allow
    // a handful at once, and each one holds its own copy of every texture and shader.
    renderer.forceContextLoss();
  }
  exit.onclick=close;
  dialog.oncancel=e=>{e.preventDefault();if(restore) resume();else close();};
  dialog.onclose=close;
  function tick(t:number){
    if(!dialog.isConnected) return close();
    frame=requestAnimationFrame(tick);
    const dt=(t-last)/1000;
    last=t;
    watchSpeed(t,dt);
    const old=p;
    // Steer relative to where the camera faces, so "up" always walks into the view.
    const ix=dx+held("d","arrowright")-held("a","arrowleft"), iz=dz+held("s","arrowdown")-held("w","arrowup");
    const oc=Math.cos(orbit), os=Math.sin(orbit);
    if(ix||iz) path=[];
    if(!restore&&!photo.state.on){
      const target=path[0];
      if(target){
        const vx=target.x-p.x, vz=target.z-p.z;
        const scale=Math.max(.12,Math.hypot(vx,vz));
        p=walkStep(p,vx/scale,vz/scale,dt);
        if(Math.hypot(target.x-p.x,target.z-p.z)<.045 || (dt>0 && p.x===old.x && p.z===old.z)) path.shift();
      } else p=walkStep(p,ix*oc-iz*os,ix*os+iz*oc,dt);
    }
    const {x,z}=p, y=elevation(x,z);
    const step=Math.hypot(x-old.x,z-old.z), moving=step>1e-5;
    // Face the way we are going, turning smoothly, and step in time with the ground covered.
    if(moving) facing=turnToward(facing,Math.atan2(x-old.x,z-old.z),dt*9);
    stride+=((moving?1:0)-stride)*Math.min(1,dt*10);
    phase+=step*7.5;
    const breath=trail.navigation && motion && !moving ? .012*(1+Math.sin(t*.0028)) : 0;
    if(hero){
      hero.group.position.set(x,y+breath,z);
      hero.group.rotation.y=facing;
      hero.pose(motion?phase:0,motion?stride:0);
    }else if(sprite){
      const step2=motion&&moving;
      sprite.position.set(x,y+breath+(step2?.085*Math.abs(Math.sin(t*.012)):0),z);
      sprite.material.rotation=step2?.08*Math.sin(t*.012):0;
    }
    if(caster){
      caster.visible=!!sprite?.visible&&renderer.shadowMap.enabled;
      caster.position.set(x,y,z);
      caster.rotation.y=Math.atan2(camera.position.x-x,camera.position.z-z);
    }
    rig?.follow(x,y,z);
    shadow.position.set(x,y+.05,z);
    shadow.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(
      elevation(x-.1,z)-elevation(x+.1,z),.2,elevation(x,z-.1)-elevation(x,z+.1)
    ).normalize());
    trail.animate?.(t,motion,p,dt);
    const zoom=(camera.aspect<.8?1.32:1)*(trail.distance?.()??1);
    // A lower chase camera that swings gently round as the Starling turns, so the walk reads as 3D.
    lean+=((hero&&moving&&!photo.state.on?Math.sin(facing)*.32:0)-lean)*Math.min(1,dt*1.6);
    // Looking up drops the camera to shoulder height and raises the gaze towards the summit.
    tilt+=(tiltGoal-tilt)*(motion?Math.min(1,dt*4):1);
    const pz=photo.state.on?clampZoom(photo.state.zoom):1;
    const away=4.5*zoom*pz*(1-.3*tilt), high=3.3*zoom*pz*(1-.72*tilt);
    const a=lean+orbit, ahead=.5+tilt*4;
    chasePos.set(x-Math.sin(a)*away,y+high,z+Math.cos(a)*away);
    chaseLook.set(x+Math.sin(a)*ahead,y+.45+tilt*2.4,z-Math.cos(a)*ahead);
    if(framing){
      frameK=motion?Math.min(1,Math.max(0,frameK+(framing.goal?1:-1)*Math.min(dt,.1)/FRAME_SECONDS)):framing.goal;
      const pose=framePose({x,y,z},framing.spot,chasePos,camera.aspect<.8);
      framedPos.set(pose.pos.x,pose.pos.y,pose.pos.z);
      framedLook.set(pose.look.x,pose.look.y,pose.look.z);
      const f=framing.goal?easeOut(frameK):1-easeOut(1-frameK);
      chasePos.lerp(framedPos,f);
      chaseLook.lerp(framedLook,f);
      if(!framing.goal && frameK<=0) framing=null;
    }
    camera.position.copy(chasePos);
    camera.lookAt(chaseLook);
    const i=nearby(p);
    use.hidden=i<0||!!restore||photo.state.on;
    const label=i<0?"":trail.label(i);
    if(useText.textContent!==label) useText.textContent=label;
    if(i>=0&&!photo.state.on) placeBadge(use,head.set(x,y+1.45,z).project(camera),innerWidth,innerHeight);
    const message=i>=0?"Tap the glowing badge or press E":trail.hint(p);
    if(hint.textContent!==message) hint.textContent=message;
    // A soft footstep at each footfall (half a stride cycle), with or without the dust puffs.
    const beat=Math.floor(phase/Math.PI);
    if(moving && beat!==heard) sfxStep();
    heard=beat;
    if(air) air.update(t,x,y,z,renderer.getPixelRatio());
    if(shift&&!shift.update(t)) shift=null;
    cycle?.update(t,x,y,z,renderer.getPixelRatio());
    if(dust){
      // A little puff of dust at each footfall (half a stride cycle).
      const fall=Math.floor(phase/Math.PI);
      if(moving && fall!==footfall) dust.puff(t,x,y,z);
      footfall=fall;
      dust.update(t);
    }
    if(wind){
      windTime.value=(t*.001)%1000;
      // Models load in late, so look for new leaves every 90 frames.
      if(frames++%90===1) wind.scan(scene);
    }
    if(glow) glow.render();
    else renderer.render(scene,camera);
    if(sprite){
      renderer.autoClear=false;
      renderer.render(overlay,camera);
      renderer.autoClear=true;
    }
    // Photo Mode: read the frame straight after drawing it, before the browser clears the buffer.
    if(grab){ const use=grab; grab=undefined; use(renderer.domElement); }
  }
  frame=requestAnimationFrame(tick);
  return close;
}

/** Frees the GPU side of everything in a scene: geometry, materials and every texture a material holds. */
export function freeScene(scene:T.Scene){
  const textures=new Set<T.Texture>();
  scene.traverse(o=>{
    if(!(o instanceof T.Mesh||o instanceof T.Line||o instanceof T.Points||o instanceof T.Sprite)) return;
    o.geometry.dispose();
    for(const m of [o.material].flat() as T.Material[]){
      for(const v of Object.values(m)) if(v instanceof T.Texture) textures.add(v);
      if(m instanceof T.ShaderMaterial) for(const u of Object.values(m.uniforms)) if(u?.value instanceof T.Texture) textures.add(u.value);
      m.dispose();
    }
  });
  if(scene.background instanceof T.Texture) textures.add(scene.background);
  if(scene.environment) textures.add(scene.environment);
  textures.forEach(t=>t.dispose());
}

/** Badge clamps (px): below the top bar and pings, above the joystick and Look up button, never off the sides. */
export const BADGE_TOP=150, BADGE_BOTTOM=300, BADGE_SIDE=120;
/** Where the floating pick-up badge sits, from a projected point (-1..1), kept out of the thumb zones. */
export function badgeSpot(nx:number,ny:number,w:number,h:number):{left:number;top:number}{
  const clamp=(v:number,lo:number,hi:number)=>Math.min(Math.max(v,lo),Math.max(lo,hi));
  return { left:Math.round(clamp((nx+1)/2*w,BADGE_SIDE,w-BADGE_SIDE)), top:Math.round(clamp((1-ny)/2*h,BADGE_TOP,h-BADGE_BOTTOM)) };
}
function placeBadge(el:HTMLElement,v:T.Vector3,w:number,h:number){
  const {left,top}=badgeSpot(v.x,v.y,w,h);
  el.style.left=left+"px";
  el.style.top=top+"px";
}
