// @ts-nocheck
/** "Save my Starling": word codes, locking on the device, and the save/restore API with its 12-month cleanup. */
import { beforeEach, describe, expect, it } from "vitest";
import { handleApi } from "../server/api";
import { runCleanup } from "../server/cleanup";
import { applySnapshot, countStarlings, deriveFromCode, fetchBackup, lock, saveBackup, takeSnapshot, unlock } from "../src/backup/backup";
import { BACKUP_WORDS, makeCode, normaliseCode, unknownWords } from "../src/backup/words";
import { createTestD1 } from "./helpers/d1";

const NOW = new Date("2026-12-19T02:00:00Z");
const SITE = "https://starborn-companion.pages.dev";
let db, raw, env, ip = 0;

function memoryStore(init = {}) {
  const map = new Map(Object.entries(init));
  return {
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, String(v)); },
    map,
  };
}

/** Sends the client's requests straight into the real API handler. */
const apiFetch = (now = NOW) => (url, init) =>
  handleApi(new Request(SITE + url, { ...init, headers: { ...init.headers, Origin: SITE, "CF-Connecting-IP": "203.0.113." + (ip++ % 250) } }), env, now);

beforeEach(() => {
  ({ d1: db, raw } = createTestD1());
  env = { DB: db, RATE_LIMIT_PEPPER: "test-pepper-not-a-secret" };
});

describe("migration 0007_backups.sql", () => {
  it("is the newest migration and holds only an id, the locked copy and two times", () => {
    const columns = raw.prepare("PRAGMA table_info(backups)").all().map((column) => column.name);
    expect(columns).toEqual(["id", "data", "updated_at", "used_at"]);
  });
});

describe("word codes", () => {
  it("has 256 different lower-case words", () => {
    expect(BACKUP_WORDS.length).toBe(256);
    expect(new Set(BACKUP_WORDS).size).toBe(256);
    for (const word of BACKUP_WORDS) expect(word).toMatch(/^[a-z]{3,10}$/);
  });
  it("makes four words and reads them back however they are typed", () => {
    const code = makeCode((b) => b.set([0, 1, 2, 255]));
    expect(code).toBe("acorn amber anchor zucchini");
    expect(normaliseCode("  Acorn-AMBER, anchor.  zucchini ")).toBe(code);
    expect(normaliseCode("acorn amber anchor")).toBeNull();
    expect(unknownWords("acorn ambr anchor zucchini")).toEqual(["ambr"]);
  });
});

describe("locking", () => {
  it("only the right code opens a copy, and the server id gives nothing away", async () => {
    const snap = { version: 1, savedAt: NOW.toISOString(), items: { "starborn.companions.v2": "{\"list\":[]}" } };
    const right = await deriveFromCode("moon otter pebble glow");
    const wrong = await deriveFromCode("moon otter pebble wish");
    expect(right.id).toMatch(/^[0-9a-f]{64}$/);
    expect(right.id).not.toBe(wrong.id);
    const blob = await lock(snap, right.key);
    expect(blob).not.toContain("starborn");
    expect(await unlock(blob, right.key)).toEqual(snap);
    expect(await unlock(blob, wrong.key)).toBeNull();
  });
});

describe("save and bring back", () => {
  const roster = JSON.stringify({ list: [{ id: "a" }, { id: "b" }], currentId: "a" });

  it("round-trips every Starborn key, skipping the dev clock and other sites' keys", async () => {
    const phone = memoryStore({ "starborn.companions.v2": roster, "starborn.garden.v1": "{}", "starborn.devNow": "x", "other.key": "y" });
    const snap = takeSnapshot(phone, NOW);
    expect(Object.keys(snap.items).sort()).toEqual(["starborn.companions.v2", "starborn.garden.v1"]);
    expect(countStarlings(snap)).toBe(2);
    expect(await saveBackup("cedar comet ember fox", snap, apiFetch())).toBe("saved");
    const stored = raw.prepare("SELECT * FROM backups").all();
    expect(stored).toHaveLength(1);
    expect(stored[0].data).not.toContain("starborn");

    const fresh = memoryStore();
    const back = await fetchBackup("cedar comet ember fox", apiFetch());
    expect(back.ok).toBe(true);
    applySnapshot(fresh, back.snapshot);
    expect(fresh.getItem("starborn.companions.v2")).toBe(roster);
    expect((await fetchBackup("cedar comet ember wish", apiFetch())).ok).toBe(false);
  });

  it("saving again with the same words updates the one copy", async () => {
    const snap = (n) => ({ version: 1, savedAt: NOW.toISOString(), items: { "starborn.theme": n } });
    await saveBackup("cedar comet ember fox", snap("dark"), apiFetch());
    await saveBackup("cedar comet ember fox", snap("light"), apiFetch());
    expect(raw.prepare("SELECT COUNT(*) AS n FROM backups").get().n).toBe(1);
    const back = await fetchBackup("cedar comet ember fox", apiFetch());
    expect(back.snapshot.items["starborn.theme"]).toBe("light");
  });

  it("refuses bad bodies and requests with no Origin", async () => {
    const send = (body, origin = SITE) => handleApi(new Request(SITE + "/api/v1/backup", { method: "POST", headers: { "Content-Type": "application/json", ...(origin ? { Origin: origin } : {}), "CF-Connecting-IP": "203.0.113.9" }, body: JSON.stringify(body) }), env, NOW);
    expect((await send({ id: "nope", data: "A".repeat(60) })).status).toBe(400);
    expect((await send({ id: "a".repeat(64), data: "A".repeat(60), name: "x" })).status).toBe(400);
    expect((await send({ id: "a".repeat(64), data: "A".repeat(60) }, null)).status).toBe(403);
    expect((await send({ id: "a".repeat(64), data: "A".repeat(60) })).status).toBe(204);
  });

  it("deletes copies nobody has used for 12 months", async () => {
    const snap = { version: 1, savedAt: NOW.toISOString(), items: { "starborn.theme": "dark" } };
    await saveBackup("cedar comet ember fox", snap, apiFetch(new Date("2025-11-01T00:00:00Z")));
    await saveBackup("cedar comet ember owl", snap, apiFetch());
    await runCleanup(db, NOW);
    expect(raw.prepare("SELECT COUNT(*) AS n FROM backups").get().n).toBe(1);
  });
});
