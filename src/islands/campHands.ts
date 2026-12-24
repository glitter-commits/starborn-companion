import "./campHands.css";

export function driftwood(stoke:()=>void) {
  const strip=document.createElement("div");
  strip.className="camp-wood";
  strip.innerHTML='<button type="button" aria-label="Add driftwood">🪵</button> Drag to fire → <span>🔥</span>';
  const log=strip.querySelector("button")!;
  const fire=strip.querySelector("span")!;
  log.onpointerdown=e=>{
    if(e.button!==0) return;
    log.setPointerCapture(e.pointerId);
    const x=e.clientX,y=e.clientY;
    log.onpointermove=m=>{log.style.transform="translate("+(m.clientX-x)+"px,"+(m.clientY-y)+"px)";};
  };
  log.onlostpointercapture=()=>{ log.style.transform=""; log.onpointermove=null; };
  log.onpointerup=e=>{
    if(!log.hasPointerCapture(e.pointerId)) return;
    const r=fire.getBoundingClientRect();
    if(Math.hypot(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2)<36) stoke();
  };
  log.onclick=e=>{if(e.detail===0) stoke();};
  return strip;
}

// Cassiopeia's five bright stars, in order across the W.
const stars=[[10,28],[30,70],[50,40],[70,72],[90,22]];
export function traceSky(){
  const sky=document.createElement("div");
  sky.className="camp-trace";
  sky.innerHTML='<svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none"><polyline fill="none" stroke="#ffdb8a" stroke-width="1.2"/></svg>';
  const line=sky.querySelector("polyline")!;
  const label=document.createElement("small");
  label.setAttribute("role","status");
  let count=0;
  const buttons=stars.map(([x,y],i)=>{
    const b=document.createElement("button");
    b.type="button";
    b.style.left=x+"%"; b.style.top=y+"%";
    b.textContent="✦";
    b.setAttribute("aria-label","Star "+(i+1));
    b.onclick=()=>touch(i);
    sky.append(b);
    return b;
  });
  function touch(i:number){
    if(count===stars.length && i===0) count=0;
    if(i===count) count++;
    draw();
  }
  function draw(){
    buttons.forEach((b,i)=>{b.dataset.state=i<count?"lit":i===count?"next":"dim";});
    line.setAttribute("points",stars.slice(0,count).map(p=>p.join(",")).join(" "));
    label.textContent=count===5?"Cassiopeia ✦ Tap the first star to trace again":"Tap or swipe along the stars · "+count+"/5";
  }
  const trace=(e:PointerEvent)=>{
    const i=count===5?0:count;
    const r=buttons[i].getBoundingClientRect();
    if(Math.hypot(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2)<=26) touch(i);
  };
  sky.onpointerdown=e=>{sky.setPointerCapture(e.pointerId); trace(e);};
  sky.onpointermove=e=>{if(sky.hasPointerCapture(e.pointerId)) trace(e);};
  sky.append(label);
  draw();
  return sky;
}

export function nightSound(){
  const button=document.createElement("button");
  button.type="button";
  const audio=new Audio();
  audio.loop=true;
  audio.volume=.38;
  const stop=()=>{
    audio.pause();
    button.textContent="Night sound · Off";
    button.setAttribute("aria-pressed","false");
  };
  stop();
  button.onclick=async()=>{
    if(!audio.paused) return stop();
    if(!audio.src) audio.src="./camp-night.mp3";
    try {
      await audio.play();
      button.textContent="Night sound · On";
      button.setAttribute("aria-pressed","true");
    } catch {
      stop();
      button.textContent="Sound unavailable · Retry";
    }
  };
  return {button,stop};
}
