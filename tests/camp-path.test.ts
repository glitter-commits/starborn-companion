import { expect, it } from "vitest";
import { elevation, nearby, onTrail, stops, trailStart, walkStep } from "../src/islands/campPath";

it("walks to every activity from the southern path without crossing the campsite props", () => {
  stops.forEach((stop, i) => {
    let p = trailStart;
    for (let n = 0; n < 180; n++) p = walkStep(p, Math.sign(stop.x - p.x), 0, 1/60);
    for (let n = 0; n < 270; n++) p = walkStep(p, 0, Math.sign(stop.z - p.z), 1/60);
    expect(nearby(p)).toBe(i);
    expect(onTrail(p.x, p.z)).toBe(true);
  });
});

it("climbs onto a continuous ring around the lava and blocks the inner drop", () => {
  expect(elevation(4,-4.25) - elevation(4,0)).toBeCloseTo(3.4);
  for (let i = 0; i < 360; i++) {
    const a = i * Math.PI / 180;
    expect(onTrail(4+2.7*Math.sin(a), -7+2.7*Math.cos(a))).toBe(true);
  }
  expect(onTrail(4,-5)).toBe(false);
});

it("keeps diagonal speed constant and stops at the rim and bedroll", () => {
  const {x,z} = walkStep(trailStart, 1, 1, 1/60);
  expect(Math.hypot(x-trailStart.x,z-trailStart.z)).toBeCloseTo(0.03);
  expect(walkStep({x: 0,z: 2.09}, 0,-1,1).z).toBe(2.09);
  expect(walkStep({x: 4.44,z: 1}, 1,0,1).x).toBe(4.44);
});
