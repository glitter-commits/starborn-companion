import * as T from "three";
import type { Position } from "./campPath";
import { buildWalker, tonesFromArt, turnToward, walker3dOn } from "./walker3d";
import { rigOf, shadeForShadows, skyReflections } from "./atmosphere";
import "./campWalk.css";

export interface Trail {
  title:string;
  home:string;
  start:Position;
  nearby:(p:Position)=>number;
  elevation:(x:number,z:number)=>number;
  walkStep:(p:Position,dx:number,dz:number,dt:number)=>Position;
  label:(i:number)=>string;
  hint:(p:Position)=>string;
  distance?:()=>number;
  animate?:(t:number,motion:boolean)=>void;
  transition?:(i:number,p:Position)=>boolean;
  reset?:()=>void;
  interact:(i:number)=>HTMLElement[];
  dispose?:()=>void;
}
export function runWalk(root:HTMLElement,scene:T.Scene,land:T.Group,art:HTMLCanvasElement,trail:Trail){
  const {start:trailStart,nearby,elevation,walkStep}=trail;
  const renderer=new T.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
  // Soft sun shadows when the walk set up a light rig (atmosphere.ts). Switched off below if the phone struggles.
  const rig=rigOf(scene);
  renderer.shadowMap.enabled=!!rig;
  renderer.shadowMap.type=T.PCFShadowMap;
  const camera=new T.PerspectiveCamera(51,1,.05,55);
  // A soft contact blob under the feet; lighter when the sun also casts a real shadow.
  const shadow=new T.Mesh(new T.CircleGeometry(.29,22),new T.MeshBasicMaterial({color:0x190d28,transparent:true,opacity:rig?.3:.46}));
  land.add(shadow);
  // The Starling: the painted sprite, or the jointed 3D figure when the switch in walker3d.ts is on.
  const hero=walker3dOn()?buildWalker(tonesFromArt(art)):null;
  let texture:T.CanvasTexture|undefined, sprite:T.Sprite|undefined;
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
    scene.add(sprite);
    if(rig){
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
  let lowFx=!rig, slow=0, counted=0;
  const begun=performance.now();
  /** One check, a couple of seconds in: if most frames take longer than 34 ms, drop the shadows for the rest of the walk. */
  function watchSpeed(t:number,dt:number){
    if(lowFx || t-begun<1500) return;
    counted++;
    if(dt>.034) slow++;
    if(counted<90) return;
    lowFx=true;
    if(slow<60) return;
    renderer.shadowMap.enabled=false;
    rig!.sun.castShadow=false;
    shadow.material.opacity=.46;
    if(caster) caster.visible=false;
    scene.traverse(o=>{ if(o instanceof T.Mesh) for(const m of [o.material].flat()) m.needsUpdate=true; });
  }
  let facing=0, stride=0, phase=0, lean=0;
  const dialog=document.createElement("dialog");
  dialog.className="camp-walk";
  dialog.setAttribute("aria-label",trail.title);
  dialog.innerHTML='<header><button>Back to tent</button><button>Leave trail</button></header><footer><span></span><button></button></footer><section hidden><button class="walk-on">Keep walking ↩</button></section><div class="walk-stick" aria-hidden="true"><i></i></div>';
  const [home,exit,use,back]=dialog.querySelectorAll("button");
  home.textContent=trail.home;
  const hint=dialog.querySelector("span")!;
  const panel=dialog.querySelector("section")!;
  const canvas=renderer.domElement;
  dialog.prepend(canvas);
  root.append(dialog);
  dialog.showModal();
  const motion=!matchMedia("(prefers-reduced-motion: reduce)").matches;
  let p=trailStart, last=performance.now(), frame=0, ended=false;
  const keys=new Set<string>();
  let drag:{x:number;z:number;id:number}|undefined, dx=0,dz=0;
  function stop(){ drag=undefined; dx=dz=0; keys.clear(); }
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,z:e.clientY,id:e.pointerId};
  };
  canvas.onpointermove=e=>{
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
  canvas.onlostpointercapture=stop;
  canvas.onpointerup=canvas.onpointercancel=stop;
  window.addEventListener("blur",stop);
  home.onclick=()=>{ stop(); trail.reset?.(); p={...trailStart}; };
  let restore:(()=>void)|undefined;
  function resume(){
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
    if(trail.transition?.(i,p)) { exit.focus({preventScroll:true}); return; }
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
        if(restore) resume();
        else close();
      }
      return;
    }
    if(restore) return;
    const key=e.key.toLowerCase();
    if(key==="e" && !e.repeat) use.click();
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
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
  });
  size.observe(dialog);
  function close(){
    if(ended) return;
    ended=true;
    restore?.();
    cancelAnimationFrame(frame);
    size.disconnect();
    window.removeEventListener("blur",stop);
    dialog.close();
    dialog.remove();
    land.traverse(o=>{
      if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose();}
    });
    hero?.dispose();
    caster?.geometry.dispose();
    (caster?.material as T.Material|undefined)?.dispose();
    caster?.customDepthMaterial?.dispose();
    sky?.dispose();
    rig?.dispose();
    sprite?.material.dispose();
    texture?.dispose();
    trail.dispose?.();
    renderer.dispose();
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
    if(!restore) p=walkStep(p,dx+held("d","arrowright")-held("a","arrowleft"),dz+held("s","arrowdown")-held("w","arrowup"),dt);
    const {x,z}=p, y=elevation(x,z);
    const step=Math.hypot(x-old.x,z-old.z), moving=step>1e-5;
    // Face the way we are going, turning smoothly, and step in time with the ground covered.
    if(moving) facing=turnToward(facing,Math.atan2(x-old.x,z-old.z),dt*9);
    stride+=((moving?1:0)-stride)*Math.min(1,dt*10);
    phase+=step*7.5;
    if(hero){
      hero.group.position.set(x,y,z);
      hero.group.rotation.y=facing;
      hero.pose(motion?phase:0,motion?stride:0);
    }else if(sprite){
      const step2=motion&&moving;
      sprite.position.set(x,y+(step2?.085*Math.abs(Math.sin(t*.012)):0),z);
      sprite.material.rotation=step2?.08*Math.sin(t*.012):0;
    }
    if(caster){
      caster.visible=!!sprite?.visible;
      caster.position.set(x,y,z);
      caster.rotation.y=Math.atan2(camera.position.x-x,camera.position.z-z);
    }
    rig?.follow(x,y,z);
    shadow.position.set(x,y+.05,z);
    shadow.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(
      elevation(x-.1,z)-elevation(x+.1,z),.2,elevation(x,z-.1)-elevation(x,z+.1)
    ).normalize());
    trail.animate?.(t,motion);
    const zoom=(camera.aspect<.8?1.32:1)*(trail.distance?.()??1);
    // A lower chase camera that swings gently round as the Starling turns, so the walk reads as 3D.
    lean+=((hero&&moving?Math.sin(facing)*.32:0)-lean)*Math.min(1,dt*1.6);
    camera.position.set(x-Math.sin(lean)*4.5*zoom,y+3.3*zoom,z+Math.cos(lean)*4.5*zoom);
    camera.lookAt(x,y+.45,z-.5);
    const i=nearby(p);
    use.hidden=i<0;
    const label=i<0?"":trail.label(i);
    if(use.textContent!==label) use.textContent=label;
    const message=i>=0?"Tap below or press E":trail.hint(p);
    if(hint.textContent!==message) hint.textContent=message;
    renderer.render(scene,camera);
  }
  frame=requestAnimationFrame(tick);
  return close;
}
