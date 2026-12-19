// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { gainedItems, pingLine, watchFinds } from "../src/islands/pickupPing";
import type { InventoryItem } from "../src/islands/inventory";

const item = (id: string, count: number, kind: InventoryItem["kind"] = "find"): InventoryItem => ({ id, name: id === "ember-crystal" ? "Ember crystal" : id, kind, count, icon: null });

describe("pick-up pings", () => {
  it("pings only what went up", () => {
    const gains = gainedItems([item("ember-crystal", 1), item("carrot", 3, "produce")], [item("ember-crystal", 2), item("carrot", 1, "produce"), item("rose-seed", 1, "seed")]);
    expect(gains.map(pingLine)).toEqual(["+1 Ember crystal", "+1 rose-seed"]);
  });

  it("checks the Inventory after every save and pops a ping", () => {
    const data = new Map<string, string>();
    const base = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    const read = () => [item("ember-crystal", Number(data.get("n") ?? 0))].filter((i) => i.count > 0);
    let opened = 0;
    const store = watchFinds(base, read, () => opened++);
    store.setItem("n", "1");
    const ping = document.querySelector<HTMLButtonElement>(".pickup-ping");
    expect(ping?.textContent).toContain("+1 Ember crystal");
    ping?.click();
    expect(opened).toBe(1);
    store.setItem("n", "0");
    expect(document.querySelectorAll(".pickup-ping").length).toBe(0);
  });
});
