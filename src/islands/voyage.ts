import * as T from "three";
import type { IslandMapModel, IslandPin } from "./islandMap";
import "./voyage.css";
import { wearableSprite } from "../room/spriteArt";

export function sail(root:HTMLElement, model:IslandMapModel, arrive:(pin:IslandPin)=>void, origin=1,look={moon:11,sun:8}) {
  const renderer=new T.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));
  const dialog=document.createElement("dialog");
  dialog.className="sea-chart";
  dialog.setAttribute("aria-label","Sail the Twelve Shores");
  dialog.innerHTML='<header><strong>The Twelve Shores</strong><button>Close</button></header><div class="sea-world"></div><footer><span role="status">Choose a glowing shore to set sail</span><button disabled>Choose a shore</button></footer>';
  const [close,dock]=dialog.querySelectorAll("button");
  const world=dialog.querySelector<HTMLElement>(".sea-world")!;
  const status=dialog.querySelector("span")!;
  dialog.prepend(renderer.domElement);
  root.append(dialog);
  dialog.showModal();
  const scene=new T.Scene();
  const camera=new T.OrthographicCamera(-7,7,8,-8,.1,100);
  camera.position.set(0,21,14);
  camera.lookAt(0,0,0);
  const sun=new T.DirectionalLight(0xffdbaf,2.3);
  sun.position.set(-6,12,5);
  scene.add(sun,new T.HemisphereLight(0xffe8ff,0x6856ee,1.85));
  const ocean=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    depthWrite:false,depthTest:false,
    uniforms:{time:{value:0},aspect:{value:1}},
    vertexShader:`varying vec2 v;
      void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader:`varying vec2 v;
      uniform float time,aspect;
      float hash(vec2 p){return fract(sin(dot(p,vec2(39.4,61.7)))*4783.3);}
      void main(){
        vec2 p=v*vec2(aspect,1.);
        float a=sin(p.y*10.+sin(p.x*9.+time*.28)*1.4+time*.18);
        float wave=sin(255.*p.y+sin(21.*p.x+time)*1.7+sin(p.x*54.-time));
        vec3 col=mix(vec3(.055,.036,.18),vec3(.04,.26,.38),.43+.32*a+.16*wave);
        col+=vec3(.18,.047,.24)*smoothstep(.56,1.,sin(p.x*6.-p.y*5.+time*.15));
        vec2 cell=p*49.;
        float seed=hash(floor(cell));
        vec2 q=fract(cell)-.5;
        float shine=.6+.4*sin(time*2.+seed*90.);
        if(seed>.85)col+=vec3(.8,.84,1.)*shine*(exp(-length(q)*16.)+exp(-length(q*vec2(.25,2.))*12.));
        gl_FragColor=vec4(col,1.);
      }`,
  }));
  ocean.frustumCulled=false;
  ocean.renderOrder=-10;
  scene.add(ocean);
  const shapes=[new T.CylinderGeometry(1,.77,1,10),new T.ConeGeometry(1,1,8),new T.IcosahedronGeometry(1),new T.BoxGeometry(),new T.TorusGeometry(1,.044,6,48)];
  const materials=new Map<number,T.Material>();
  function part(parent:T.Object3D,type:number,color:number,x:number,y:number,z:number,w:number,h:number,d:number){
    if(!materials.has(color)) materials.set(color,new T.MeshStandardMaterial({color,flatShading:true}));
    const mesh=new T.Mesh(shapes[type],materials.get(color)!);
    mesh.position.set(x,y,z);
    mesh.scale.set(w,h,d);
    parent.add(mesh);
    return mesh;
  }
  const palette=[0x884741,0x8ec361,0xe59a4a,0x76d8d3,0xeeb54c,0x389369,0xda86cd,0x604677,0xb27758,0xc6e2ff,0x639de8,0x4bd6bd];
  const boat=new T.Group();
  scene.add(boat);
  part(boat,0,0xba5740,0,.1,0,.33,.21,.19);
  part(boat,3,0x743941,0,.44,0,.045,.69,.045);
  part(boat,1,0xffe3a2,.12,.55,0,.25,.57,.06);
  part(boat,1,0xff7988,-.14,.47,0,.14,.42,.06);
  let passenger:T.Sprite|undefined;
  void wearableSprite(look.moon,"standing",look.sun).then(canvas=>{
    if(done)return;
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    passenger=new T.Sprite(new T.SpriteMaterial({map}));
    passenger.position.set(-.16,.48,.11);
    passenger.scale.set(.57*canvas.width/canvas.height,.57,1);
    boat.add(passenger);
  }).catch(()=>{ /* A failed outfit should not strand the boat. */ });
  const locations=model.pins.map(pin=>{
    const i=pin.index, c=palette[i],g=new T.Group();
    scene.add(g);
    part(g,0,0x493657,0,.08,0,1.06,.42,.82);
    part(g,0,c,0,.33,0,1.08,.17,.84);
    const halo=part(g,4,pin.released?0xffca54:0x7194b7,0,0,0,1.24,1,1);
    halo.rotation.x=-Math.PI/2;
    const tree=(x:number,z:number,h:number)=>{
      part(g,3,0x78412b,x,.65,z,.12,.54,.12);
      part(g,1,0x28865c,x,.82+h*.25,z,.29,h,.29);
    };
    const house=(x:number,z:number,tint:number)=>{
      part(g,3,0xffdb93,x,.7,z,.55,.58,.52);
      part(g,1,tint,x,1.16,z,.51,.5,.51);
      part(g,3,0x714056,x,.64,z+.265,.14,.4,.03);
    };
    if(i===0){
      part(g,1,0x4e3342,0,1,0,.85,1.65,.73);
      part(g,1,0xff5318,0,1.55,0,.4,.62,.34);
      for(let j=0;j<6;j++)part(g,2,0xff9829,.1*Math.sin(j),1.49-j*.18,.2+.085*j,.12,.18,.08);
    }else if(i===1){house(.25,0,0xc6553f);tree(-.5,-.22,1.1);tree(-.41,.35,.73);}
    else if(i===2){house(-.43,-.08,0xeb5932);house(.42,-.09,0x317fc3);part(g,3,0x93371f,0,.57,.39,.95,.17,.25);}
    else if(i===3){tree(-.44,0,.77);part(g,2,0xa993ff,-.45,1.25,0,.53,.53,.52);part(g,2,0xffe3ac,.39,.46,.2,.51,.12,.45);}
    else if(i===4){for(const x of [-.53,0,.53]){part(g,0,0xffeeb2,x,.78,0,.25,.79,.25);part(g,2,0xffb525,x,1.22,0,.31,x===0?.71:.32,.31);}}
    else if(i===5){for(let j=-2;j<=2;j++)tree(j*.32,.26*Math.cos(j*3),1.51-.26*Math.abs(j));}
    else if(i===8){part(g,0,0xffdfab,0,.66,0,.55,.54,.52);part(g,2,0xffbc46,0,1,0,.58,.58,.58);part(g,3,0x79519c,.44,1.37,0,.88,.24,.27).rotation.z=.51;}
    else if(i===9){
      part(g,1,0x86a7d3,.2,1,0,.68,1.67,.71);
      part(g,1,0xffffff,.2,1.55,0,.28,.67,.28);
      part(g,3,0x76849c,-.43,.87,.23,.42,1,.46);
      part(g,3,0xff6866,-.22,1.45,.23,.45,.24,.05);
    }
    else if(i===11){
      for(let j=-2;j<=2;j++)part(g,2,0xff947e,.31*j,.56,.34*Math.cos(j),.24,.32+.1*Math.abs(j),.26);
      part(g,2,0xffefda,0,1.03,0,.42,.42,.42);
    }
    else if(i===10){for(let j=-1;j<=1;j++)part(g,2,0x95f5ff,j*.49,.71,-.24*Math.cos(j*3),.39,.49,.41);part(g,4,0xffe693,0,1.12,0,.9,.75,.85).rotation.x=1.2;}
    else for(let j=-1;j<=1;j++)part(g,1,i===6?0xfaade9:0x44235c,j*.47,.94,0,.43,j===0?1.88:1.04,.45);
    const b=document.createElement("button");
    b.className="sea-pin";
    b.textContent=pin.name;
    b.setAttribute("aria-label",pin.label);
    b.dataset.open=String(pin.released);
    b.onclick=()=>choose(i);
    world.append(b);
    return {g,b,pin,halo};
  });
  let selected=-1,from=origin,started=0,travelling=false,frame=0,done=false;
  const motion=!matchMedia("(prefers-reduced-motion: reduce)").matches;
  const port=(i:number)=>locations[i].g.position.clone().add(new T.Vector3(0,.19,1.14));
  function resize(){
    const w=dialog.clientWidth,h=dialog.clientHeight;
    if(!w||!h)return;
    const aspect=w/h,cols=aspect>1.1?4:3,rows=12/cols;
    renderer.setSize(w,h,false);
    ocean.material.uniforms.aspect.value=aspect;
    const size=Math.max(1,Math.min(w/cols,(h-150)/rows));
    camera.right=w/size*1.66;
    camera.left=-camera.right;
    camera.top=h/size*1.66;
    camera.bottom=-camera.top;
    camera.updateProjectionMatrix();
    locations.forEach(({g,b},i)=>{
      const x=(i%cols-(cols-1)/2)*Math.min(w/cols,size*1.4);
      const y=((rows-1)/2-Math.floor(i/cols))*(h-150)/rows;
      g.position.set(x/size*3.32,0,(y-6)/size*4);
      b.style.left=(w/2+x)+"px"; b.style.top=(h/2+y-6)+"px";
      b.style.width=Math.min(w/cols-2,size*1.35)+"px";
      b.style.height=size+"px";
    });
    boat.position.copy(port(from));
  }
  const observer=new ResizeObserver(resize);
  observer.observe(dialog);
  resize();
  function choose(i:number){
    if(travelling||dialog.classList.contains("sea-landing"))return;
    const {pin}=locations[i];
    selected=i;
    locations.forEach(({b},j)=>b.setAttribute("aria-pressed",String(i===j)));
    dock.disabled=true;
    status.textContent=pin.name;
    if(!pin.released){dock.textContent=pin.stateText;return;}
    started=performance.now();
    travelling=true;
    dock.textContent="Sailing…";
  }
  function tick(t:number){
    if(!dialog.isConnected)return cleanup();
    frame=requestAnimationFrame(tick);
    ocean.material.uniforms.time.value=motion?t/1000:0;
    if(travelling){
      const u=motion?Math.min(1,(t-started)/1300):1;
      boat.position.lerpVectors(port(from),port(selected),u*u*(3-2*u));
      boat.position.z+=Math.sin(Math.PI*u)*.31;
      if(u>=1){
        travelling=false;
        from=selected;
        dock.disabled=false;
        dock.textContent="Go ashore";
      }
    }
    boat.rotation.z=motion ? .074*Math.sin(t*.003):0;
    for(const {halo,pin} of locations) halo.position.y=motion&&pin.released ? .055*Math.sin(t*.003+pin.index):0;
    renderer.render(scene,camera);
  }
  function cleanup(){
    if(done)return;
    done=true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    dialog.close();dialog.remove();
    passenger?.material.map?.dispose();
    passenger?.material.dispose();
    shapes.forEach(g=>g.dispose());
    materials.forEach(m=>m.dispose());
    ocean.geometry.dispose();ocean.material.dispose();
    renderer.dispose();
  }
  dock.onclick=()=>{
    const pin=locations[selected]?.pin;
    if(!pin?.released||travelling)return;
    if(!motion){cleanup();arrive(pin);return;}
    dock.disabled=true;
    dialog.classList.add("sea-landing");
    window.setTimeout(()=>{
      if(done||!dialog.isConnected)return;
      cleanup();
      arrive(pin);
    },420);
  };
  close.onclick=dialog.onclose=cleanup;
  frame=requestAnimationFrame(tick);
  return cleanup;
}
