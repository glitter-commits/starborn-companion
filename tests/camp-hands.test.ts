// @vitest-environment happy-dom
import {it, expect, vi} from "vitest";
import {campRoute,destinations} from "../src/islands/campRoute";
import {onTrail,trailStart,walkStep} from "../src/islands/campPath";
import {driftwood,traceSky} from "../src/islands/campHands";
import {clearSave, exportSave} from "../src/settings";

it("walks between every pair of stops without crossing the tent or crater",()=>{
  for(const start of [trailStart,...destinations]) for(const end of destinations){
    let p=start;
    for(const target of campRoute(start,end)){
      for(let i=0;i<500;i++){
        const x=target.x-p.x,z=target.z-p.z;
        const d=Math.hypot(x,z);
        if(d<.045) break;
        p=walkStep(p,x/Math.max(.12,d),z/Math.max(.12,d),1/30);
        if(!onTrail(p.x,p.z)) throw Error("Left trail");
      }
    }
    expect(Math.hypot(end.x-p.x,end.z-p.z)).toBeLessThan(.045);
  }
  expect(campRoute(trailStart,{x:4,z:-7})).toEqual([]);
  expect(campRoute(trailStart,{x:-1.16,z:1.2}).at(-1)).toBe(destinations[0]);
});

it("traces in order and can restart",()=>{
  const sky=traceSky(),stars=sky.querySelectorAll("button");
  stars[3].click();
  expect(sky.textContent).toContain("0/5");
  stars.forEach(b=>b.click());
  expect(sky.textContent).toContain("Cassiopeia");
  stars[0].click();
  expect(sky.textContent).toContain("1/5");
});
it("only stokes on a drop within the fire",()=>{
  let lit=0;
  const wood=driftwood(()=>lit++);
  const log=wood.querySelector("button")!;
  log.hasPointerCapture=()=>true;
  log.dispatchEvent(new PointerEvent("pointerup",{clientX:155}));
  expect(lit).toBe(0);
  log.dispatchEvent(new PointerEvent("pointerup",{clientX:12}));
  expect(lit).toBe(1);
});
it("excludes recovery credentials from exports and clears only Starborn",()=>{
  for(const key of ["starborn.camp.v1","starborn.share.v1","starborn.backupCode.v1","other"]) localStorage.setItem(key,"saved");
  expect(JSON.parse(exportSave(localStorage)).items).toEqual({"starborn.camp.v1":"saved"});
  clearSave(localStorage);
  expect(localStorage.length).toBe(1);
  expect(localStorage.getItem("other")).toBe("saved");
});

it("records a golden release once and cancels an interrupted hold",async()=>{
  const {renderIslandActivity}=await import("../src/islands/islandActivityUi");
  const root=document.createElement("div");
  document.body.append(root);
  const dispose=renderIslandActivity(root,undefined,"camp");
  vi.useFakeTimers();
  try {
    const hold=root.querySelector<HTMLButtonElement>(".camp-hold")!;
    hold.setPointerCapture=()=>{};
    const send=(event:string)=>hold.dispatchEvent(new PointerEvent(event,{pointerId:4,button:0}));
    send("pointerdown");
    vi.advanceTimersByTime(2000);
    expect(hold.dataset.roast).toBe("golden");
    send("pointercancel");
    expect(root.querySelector(".isl-toast")?.hasAttribute("data-toast")).toBe(false);
    send("pointerdown");
    vi.advanceTimersByTime(2000);
    send("pointerup");
    vi.advanceTimersByTime(4000);
    expect(root.querySelector(".isl-toast")?.getAttribute("data-toast")).toBe("golden");
    expect(JSON.parse(localStorage.getItem("starborn.camp.v1")!).golden).toBe(1);
  } finally {
    dispose();
    root.remove();
    vi.useRealTimers();
  }
});

it("keeps camp ambience opt-in and recovers when playback is unavailable", async()=>{
  const {nightSound}=await import("../src/islands/campHands");
  const play=vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
  class TestAudio {
    paused=true;
    src="";
    pause(){this.paused=true;}
    async play(){await play();this.paused=false;}
  }
  vi.stubGlobal("Audio",TestAudio);
  try {
    const {button,stop}=nightSound();
    expect(play).not.toHaveBeenCalled();
    expect(button.getAttribute("aria-pressed")).toBe("false");
    button.click();
    await vi.waitFor(()=>expect(button.textContent).toContain("Retry"));
    button.click();
    await vi.waitFor(()=>expect(button.getAttribute("aria-pressed")).toBe("true"));
    stop();
    expect(button.getAttribute("aria-pressed")).toBe("false");
  } finally {
    vi.unstubAllGlobals();
  }
});
