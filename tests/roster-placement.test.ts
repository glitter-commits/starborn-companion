/**
 * @vitest-environment happy-dom
 */
/** Ruby, 19/12/2026: the room goes first. The Your Starlings strip sits under the Sky & Room card while a Starling is open. */
import { describe, expect, it } from "vitest";
import { placeRosterStrip } from "../src/room/rosterStrip";

const page = () => {
  document.body.innerHTML = '<header></header><nav id="roster"></nav><main id="main"><section id="hatch"></section><section id="companion"><article id="homeCard"></article><article id="who"></article></section></main><footer></footer>';
  const get = (id: string) => document.getElementById(id) as HTMLElement;
  return { nav: get("roster"), home: get("homeCard"), main: get("main") };
};
const order = () => [...document.querySelectorAll("nav, article, main")].map((el) => el.id);

describe("Your Starlings strip placement", () => {
  it("moves under the Sky & Room card while a Starling is open, ahead of the profile card", () => {
    const { nav, home, main } = page();
    placeRosterStrip(nav, home, main, true);
    expect(order()).toEqual(["main", "homeCard", "roster", "who"]);
    expect(nav.parentElement?.id).toBe("companion");
  });

  it("goes back above the page for the hatch form, and keeps its listeners when moved", () => {
    const { nav, home, main } = page();
    let taps = 0;
    nav.addEventListener("click", () => { taps += 1; });
    placeRosterStrip(nav, home, main, true);
    placeRosterStrip(nav, home, main, false);
    expect(order()).toEqual(["roster", "main", "homeCard", "who"]);
    nav.click();
    expect(taps).toBe(1);
  });

  it("leaves the strip alone when it is already in place", () => {
    const { nav, home, main } = page();
    placeRosterStrip(nav, home, main, true);
    const before = nav.previousElementSibling;
    placeRosterStrip(nav, home, main, true);
    expect(nav.previousElementSibling).toBe(before);
  });
});
