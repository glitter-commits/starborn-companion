import { expect, it } from "vitest";
import { blockedCallLanguage } from "../src/call/callLanguage";

it.each(["Cunty", "cunt", "fuckface", "cuntless"])("filters %s on its own", text => {
  expect(blockedCallLanguage(text)).toBe(true);
});

it("filters call profanity while allowing ordinary conversation", () => {
  for (const text of ["fuck!", "F U C K", "fu ck", "sh!t", "b1tch", "f.u.c.k", "shiiit", "dickhead", "what the f\u200buck", "fucking hell"])
    expect(blockedCallLanguage(text), text).toBe(true);
  for (const text of ["Cassie", "class", "Scunthorpe", "passion", "I love astronomy!", "My assignment", "cockatoo"])
    expect(blockedCallLanguage(text), text).toBe(false);
});
