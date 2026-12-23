/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from "vitest";
import { enhanceWardrobe, mountGameHud } from "../src/hud/gameHud";

function picker(): HTMLDetailsElement {
  const box = document.createElement("details");
  box.className = "shade-picker";
  const summary = document.createElement("summary");
  summary.className = "shade-title";
  summary.textContent = "Dress them: colours and charms";
  const hint = document.createElement("p");
  hint.className = "hint";
  hint.textContent = "Pick a shade.";
  const head = document.createElement("div");
  head.className = "shade-group";
  const headButton = document.createElement("button");
  headButton.dataset.mode = "head";
  head.append(headButton);
  const signs = document.createElement("div");
  signs.className = "shade-group source-group";
  const sun = document.createElement("button");
  sun.className = "source-choice";
  sun.dataset.source = "head";
  sun.dataset.value = "sun";
  signs.append(sun);
  box.append(summary, hint, head, signs);
  return box;
}

describe("Dress them wardrobe", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it("opens as a sheet with the sign choices showing, and Close folds it", () => {
    const box = picker();
    document.body.append(box);
    enhanceWardrobe(box);
    expect(box.querySelector(".wardrobe-sheet")).not.toBeNull();
    expect(box.querySelector(".wardrobe-tab[data-tab='signs']")?.getAttribute("aria-selected")).toBe("true");
    expect(box.querySelector(".source-group")?.getAttribute("data-shown")).toBe("true");
    expect(box.querySelector(".shade-group:not(.source-group)")?.getAttribute("data-shown")).toBe("false");
    box.querySelector<HTMLButtonElement>(".wardrobe-tab[data-tab='head']")?.click();
    expect(box.querySelector(".source-group")?.getAttribute("data-shown")).toBe("false");
    expect(box.querySelector(".shade-group:not(.source-group)")?.getAttribute("data-shown")).toBe("true");
    box.open = true;
    box.querySelector<HTMLButtonElement>(".wardrobe-close")?.click();
    expect(box.open).toBe(false);
  });

  it("mounts a status strip whose pips ask for the Inventory", () => {
    document.body.innerHTML = '<div id="homeStage" data-view="room"></div><div id="homeNav"></div><h1 id="cName">Nyx</h1><p id="statusLine">Asleep under the heavy blanket</p><div id="big3"></div><p id="goalProgress">Step 2 of 4</p><ul class="home-facts"><li>Right now: Asleep under the heavy blanket.</li><li>Home: Black candles.</li></ul>';
    mountGameHud();
    expect(document.querySelector("#gameStatus .game-name")?.textContent).toBe("Nyx");
    expect(document.querySelector("#gameStrip .game-pips")?.getAttribute("aria-label")).toContain("step 2 of 4");
    expect(document.querySelector("#gameStrip [data-kind='home']")?.textContent).toBe("Black candles");
    expect(document.querySelectorAll(".game-dock-btn").length).toBe(0);
  });
});
