/**
 * @vitest-environment happy-dom
 */
// @ts-nocheck
/** Let them go asks first. Cancel, Escape and a click outside keep the Starling. Only the confirm button releases them. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { startApp } from "../src/app";

const html = readFileSync(path.resolve("index.html"), "utf8");
const GUILT = /miss you|missed you|\bdecay\b|come back|abandon|sorry you|guilt/i;

const perth = { label: "Perth, Australia", lat: -31.95, lon: 115.86, tz: "Australia/Perth" };
function person(id, name) {
  return { id, name, born: "1999-08-04T10:30:00.000Z", place: perth, hatchedAt: "2026-12-01T00:00:00.000Z", lastSeen: "2026-12-13T00:00:00.000Z", cheeredDates: [] };
}

function page(list, currentId) {
  document.body.innerHTML = html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>")).replace(/<script[\s\S]*?<\/script>/g, "");
  document.documentElement.dataset.theme = "dark";
  localStorage.clear();
  localStorage.setItem("starborn.companions.v2", JSON.stringify({ list, currentId }));
  localStorage.setItem("starborn.theme", "dark");
  startApp();
}

const names = () => JSON.parse(localStorage.getItem("starborn.companions.v2")).list.map((item) => item.name);
const dialog = () => document.getElementById("letGoDialog");
const key = (target, keyName, shiftKey = false) => {
  target.dispatchEvent(new KeyboardEvent("keydown", { key: keyName, shiftKey, bubbles: true, cancelable: true }));
};

beforeEach(() => {
  vi.restoreAllMocks();
  window.confirm = vi.fn(() => false);
  window.alert = vi.fn();
});

describe("Let them go confirmation", () => {
  it("does not use the browser confirm or alert, and the two actions are distinct", () => {
    page([person("v", "Vesper")], "v");
    const hatch = document.getElementById("newBtn");
    const release = document.getElementById("letGo");
    expect(hatch.textContent).toContain("Hatch another");
    expect(release.textContent).toContain("Let them go");
    expect(hatch.classList.contains("star-button-hatch")).toBe(true);
    expect(release.classList.contains("star-button-release")).toBe(true);
    expect(hatch.querySelector("img.star-button-icon")).not.toBeNull();
    expect(release.querySelector("img.star-button-icon")).not.toBeNull();
    expect(release.getAttribute("aria-haspopup")).toBe("dialog");
    expect(release.getAttribute("aria-controls")).toBe("letGoDialog");
    const box = dialog();
    expect(box.getAttribute("aria-labelledby")).toBe("letGoTitle");
    expect(box.getAttribute("aria-describedby")).toBe("letGoText");
    expect(box.textContent).toContain("Cancel");
    expect(window.confirm).not.toHaveBeenCalled();
    expect(window.alert).not.toHaveBeenCalled();
  });

  it("asks before releasing, and Cancel, Escape and a click outside all keep them", () => {
    page([person("v", "Vesper")], "v");
    document.getElementById("letGo").click();
    const box = dialog();
    expect(box.open).toBe(true);
    expect(document.getElementById("letGoText").textContent).toBe("Vesper will be gone for good. This clears them from this browser.");
    expect(box.textContent).not.toMatch(GUILT);
    expect(document.activeElement).toBe(document.getElementById("letGoCancel"));
    expect(names()).toEqual(["Vesper"]);
    expect(window.confirm).not.toHaveBeenCalled();
    expect(window.alert).not.toHaveBeenCalled();

    document.getElementById("letGoCancel").click();
    expect(box.open).toBe(false);
    expect(names()).toEqual(["Vesper"]);
    expect(document.getElementById("cName").textContent).toBe("Vesper");
    expect(document.activeElement).toBe(document.getElementById("letGo"));

    document.getElementById("letGo").click();
    key(box, "Escape");
    expect(box.open).toBe(false);
    expect(names()).toEqual(["Vesper"]);

    document.getElementById("letGo").click();
    box.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(box.open).toBe(false);
    expect(names()).toEqual(["Vesper"]);
  });

  it("traps Tab inside the dialog and still does not release", () => {
    page([person("v", "Vesper")], "v");
    document.getElementById("letGo").click();
    const box = dialog();
    const cancel = document.getElementById("letGoCancel");
    const yes = document.getElementById("letGoConfirm");
    cancel.focus();
    key(box, "Tab", true);
    expect(document.activeElement).toBe(yes);
    key(box, "Tab");
    expect(document.activeElement).toBe(cancel);
    expect(names()).toEqual(["Vesper"]);
    expect(box.open).toBe(true);
  });

  it("releases only when the confirm button is used", () => {
    page([person("v", "Vesper"), person("s", "Sol")], "v");
    document.getElementById("letGo").click();
    document.getElementById("letGoConfirm").click();
    expect(dialog().open).toBe(false);
    expect(names()).toEqual(["Sol"]);
    expect(document.getElementById("cName").textContent).toBe("Sol");
    expect(document.getElementById("status").textContent).toContain("Vesper has left this browser.");
  });

  it("returns to the hatchery when the last Starling is released", () => {
    page([person("v", "Vesper")], "v");
    document.getElementById("letGo").click();
    document.getElementById("letGoConfirm").click();
    expect(names()).toEqual([]);
    expect(document.getElementById("hatch").hidden).toBe(false);
    expect(document.getElementById("companion").hidden).toBe(true);
    expect(document.activeElement).toBe(document.getElementById("fName"));
  });

  it("says a shared card goes too, without releasing on that sentence alone", () => {
    page([person("v", "Vesper")], "v");
    localStorage.setItem("starborn.share.v1", JSON.stringify({
      version: 1,
      cards: { v: { cardId: "a".repeat(32), ownerToken: "b".repeat(64), shared: true, chartVersion: 2, circles: [] } },
      createdCircles: {},
      joinedCircles: [],
      blocked: [],
    }));
    document.getElementById("letGo").click();
    expect(document.getElementById("letGoText").textContent).toBe("Vesper will be gone for good. This clears them from this browser. Their shared card goes too.");
    key(dialog(), "Escape");
    expect(names()).toEqual(["Vesper"]);
  });
});
