/**
 * @vitest-environment happy-dom
 */
// @ts-nocheck
/** The Rant at Ruby box: exact copy, send, sent and error, and no email address in the client. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { wireRant } from "../src/rant";
import { RANT_COPY } from "../src/rantCopy";

const html = readFileSync(path.resolve("index.html"), "utf8");
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;

function page() {
  document.body.innerHTML = html.slice(html.indexOf('<article class="card rant-card"'), html.indexOf('id="comingSoon"'));
}

const message = () => document.getElementById("rantMessage");
const status = () => document.getElementById("rantStatus");
const submit = () => document.getElementById("rantForm").dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));

beforeEach(() => page());

describe("Rant at Ruby", () => {
  it("uses the owner's copy, an envelope send button, and no email address", () => {
    const card = document.getElementById("rantCard");
    expect(document.getElementById("rantTitle").textContent).toBe(RANT_COPY.title);
    expect(document.getElementById("rantSub").textContent).toBe(RANT_COPY.sub);
    expect(message().getAttribute("placeholder")).toBe(RANT_COPY.placeholder);
    expect(document.getElementById("rantSend").getAttribute("aria-label")).toBe(RANT_COPY.sendLabel);
    expect(document.getElementById("rantSend").querySelector("svg")).not.toBeNull();
    expect(card.querySelector("details, summary")).toBeNull();
    expect(message().getAttribute("aria-describedby")).toContain("rantSub");
    expect(status().getAttribute("aria-live")).toBe("polite");
    const sources = ["index.html", "src/rant.ts", "src/rantCopy.ts", "server/rant.ts"].map((file) => readFileSync(path.resolve(file), "utf8")).join("\n");
    expect(sources).not.toMatch(EMAIL);
    expect(sources).not.toContain("mailto:");
  });

  it("asks for a few words and does not send an empty note", async () => {
    const fetchImpl = vi.fn();
    wireRant({ fetchImpl });
    message().value = "   ";
    submit();
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(status().textContent).toBe(RANT_COPY.empty);
    expect(message().getAttribute("aria-invalid")).toBe("true");
  });

  it("posts the message only, then shows the sent state", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ id: "a".repeat(32) }), { status: 201 }));
    wireRant({ fetchImpl });
    message().value = "The list fought back.";
    submit();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("/api/v1/rant");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ message: "The list fought back." });
    expect(document.getElementById("rantForm").hidden).toBe(true);
    expect(document.getElementById("rantSent").hidden).toBe(false);
    expect(document.getElementById("rantThanks").textContent).toBe(RANT_COPY.sent);
    expect(document.getElementById("rantTitle").textContent).toBe(RANT_COPY.title);
  });

  it("keeps the words on an error and on a rate limit", async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: "server_error" }), { status: 500 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: "rate_limited" }), { status: 429 }));
    wireRant({ fetchImpl });
    message().value = "Still here";
    submit();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(status().textContent).toBe(RANT_COPY.failed);
    expect(message().value).toBe("Still here");
    expect(document.getElementById("rantForm").hidden).toBe(false);
    submit();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(status().textContent).toBe(RANT_COPY.busy);
    expect(message().value).toBe("Still here");
  });
});
