/**
 * @vitest-environment happy-dom
 */
// @ts-nocheck
// "Report a bug" button and form.
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildContext, openBugReport, screenLabel } from "../src/bugReport";
import { BUG_COPY } from "../src/bugReportCopy";

const read = (file) => readFileSync(path.resolve(file), "utf8");
const html = read("index.html");
const EMOJI = /\p{Extended_Pictographic}|\uFE0F/u;
const NOW = new Date("2026-12-15T02:00:00.000Z");
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function page() {
  document.body.innerHTML = html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>")).replace(/<script[\s\S]*?<\/script>/g, "");
  document.documentElement.dataset.theme = "dark";
}
const field = (id) => document.getElementById(id);
const submit = async () => {
  field("bugDialog").querySelector("form").dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
  await tick();
  await tick();
};
const ok = () => new Response(JSON.stringify({ id: "a".repeat(32) }), { status: 201 });

beforeEach(() => {
  page();
  // happy-dom runs showModal; make the dialog state explicit in case a build leaves it out.
  if (typeof HTMLDialogElement.prototype.showModal !== "function") {
    HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
    HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); this.dispatchEvent(new Event("close")); };
  }
});

describe("the button", () => {
  it("is a quiet footer button next to Changelog and Privacy, named Report a bug", () => {
    const footer = html.slice(html.indexOf('<footer class="site-footer">'), html.indexOf("</footer>"));
    expect(footer).toContain('id="bugBtn"');
    expect(footer).toContain('aria-haspopup="dialog"');
    expect(footer).toMatch(/<button[^>]*id="bugBtn"[^>]*>Report a bug<\/button>/);
    expect(footer.indexOf("privacy.html")).toBeLessThan(footer.indexOf("bugBtn"));
    expect(BUG_COPY.button).toBe("Report a bug");
  });

  it("is wired in the app to the lazy-loaded form", () => {
    const app = read("src/app.ts");
    expect(app).toContain('qs<HTMLButtonElement>("#bugBtn")');
    expect(app).toContain('import("./bugReport")');
    expect(app).toContain(BUG_COPY.notLoaded);
  });
});

describe("the form", () => {
  it("opens with the two questions, the right limits and a note about what is sent", () => {
    openBugReport({});
    const dialog = field("bugDialog");
    expect(dialog.hasAttribute("open")).toBe(true);
    expect(dialog.getAttribute("aria-labelledby")).toBe("bugTitle");
    expect(field("bugTitle").textContent).toBe("Report a bug");
    expect(dialog.textContent).toContain("What happened?");
    expect(dialog.textContent).toContain("What were you doing?");
    expect(dialog.textContent).toContain("(optional)");
    const message = field("bugMessage");
    const steps = field("bugSteps");
    expect(message.required).toBe(true);
    expect(message.maxLength).toBe(2000);
    expect(steps.required).toBe(false);
    expect(steps.maxLength).toBe(1000);
    expect(message.labels[0].textContent).toContain("What happened?");
    expect(dialog.textContent).toContain("Birth details, names and diary text are never added.");
    expect(dialog.querySelector('a[href="./privacy.html"]')).not.toBeNull();
    expect(document.activeElement).toBe(message);
  });

  it("asks for a few words, without sending anything, when What happened is empty", async () => {
    const fetchImpl = vi.fn();
    openBugReport({ fetchImpl });
    field("bugSteps").value = "Only the second box";
    await submit();
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(field("bugError").textContent).toBe(BUG_COPY.empty);
    expect(field("bugMessage").getAttribute("aria-invalid")).toBe("true");
  });

  it("sends the report, shows a soft thank you and clears the boxes", async () => {
    const fetchImpl = vi.fn(async () => ok());
    openBugReport({ fetchImpl, now: () => NOW });
    field("bugMessage").value = "  The room is blank  ";
    field("bugSteps").value = "Switching tabs";
    await submit();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("/api/v1/bug-report");
    expect(init.method).toBe("POST");
    expect(init.headers["Content-Type"]).toBe("application/json");
    const body = JSON.parse(init.body);
    expect(Object.keys(body).sort()).toEqual(["context", "message", "steps"]);
    expect(body.message).toBe("The room is blank");
    expect(body.steps).toBe("Switching tabs");
    const done = field("bugDialog").querySelector(".bug-done");
    expect(done.hidden).toBe(false);
    expect(done.textContent).toContain(BUG_COPY.thanks);
    expect(field("bugDialog").querySelector(".bug-form").hidden).toBe(true);
    expect(field("bugMessage").value).toBe("");
    expect(field("bugSteps").value).toBe("");
  });

  it("leaves steps out of the request when it is empty", async () => {
    const fetchImpl = vi.fn(async () => ok());
    openBugReport({ fetchImpl });
    field("bugMessage").value = "Something odd";
    await submit();
    expect(Object.keys(JSON.parse(fetchImpl.mock.calls[0][1].body)).sort()).toEqual(["context", "message"]);
  });

  it("on a failed send shows a friendly message and keeps what was typed, then a retry works", async () => {
    const fetchImpl = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(new Response("{}", { status: 500 })).mockResolvedValueOnce(new Response("{}", { status: 429 })).mockResolvedValueOnce(ok());
    openBugReport({ fetchImpl });
    field("bugMessage").value = "My long careful words";
    field("bugSteps").value = "My steps";
    await submit();
    expect(field("bugError").textContent).toBe(BUG_COPY.failed);
    expect(field("bugMessage").value).toBe("My long careful words");
    expect(field("bugSteps").value).toBe("My steps");
    expect(field("bugDialog").querySelector(".bug-done").hidden).toBe(true);
    await submit();
    expect(field("bugError").textContent).toBe(BUG_COPY.failed);
    await submit();
    expect(field("bugError").textContent).toBe(BUG_COPY.busy);
    expect(field("bugMessage").value).toBe("My long careful words");
    await submit();
    expect(field("bugError").textContent).toBe("");
    expect(field("bugDialog").querySelector(".bug-done").hidden).toBe(false);
    expect(fetchImpl).toHaveBeenCalledTimes(4);
  });

  it("does not send twice while a send is in flight", async () => {
    let release;
    const fetchImpl = vi.fn(() => new Promise((resolve) => (release = () => resolve(ok()))));
    openBugReport({ fetchImpl });
    field("bugMessage").value = "Once only";
    const first = submit();
    await tick();
    expect(field("bugDialog").querySelector('button[type="submit"]').textContent).toBe(BUG_COPY.sending);
    expect(field("bugDialog").querySelector('button[type="submit"]').disabled).toBe(true);
    await submit();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    release();
    await first;
    await tick();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("keeps a draft when it is cancelled, and shows the form again on the next open", async () => {
    openBugReport({});
    field("bugMessage").value = "Half written";
    field("bugDialog").close();
    openBugReport({});
    expect(field("bugMessage").value).toBe("Half written");
    expect(field("bugDialog").querySelector(".bug-form").hidden).toBe(false);
    expect(document.querySelectorAll("#bugDialog")).toHaveLength(1);
  });

  it("returns focus to the button that opened it", () => {
    const trigger = field("bugBtn");
    openBugReport({ trigger });
    field("bugDialog").close();
    expect(document.activeElement).toBe(trigger);
  });
});

describe("what is attached", () => {
  it("is the version, page, screen, browser, sizes, theme and time, and nothing else", () => {
    document.documentElement.dataset.theme = "light";
    const context = buildContext(NOW);
    expect(Object.keys(context).sort()).toEqual(["commit", "page", "pixelRatio", "screen", "screenSize", "sentAt", "theme", "userAgent", "viewport"]);
    expect(context.theme).toBe("light");
    expect(context.sentAt).toBe("2026-12-15T02:00:00.000Z");
    expect(context.viewport).toMatch(/^\d+x\d+$/);
    expect(context.screenSize).toMatch(/^\d+x\d+$/);
    expect(context.commit).toMatch(/^[0-9a-z.-]{1,40}$/i);
    expect(context.page.startsWith("/")).toBe(true);
    expect(context.userAgent.length).toBeGreaterThan(0);
  });

  it("never carries a Starling name, a birth detail, diary text or anything typed", async () => {
    localStorage.setItem("starborn.companions.v2", JSON.stringify({ list: [{ id: "v", name: "Vesper", born: "1999-08-04T10:30:00.000Z", place: { label: "Perth, Australia" } }], currentId: "v" }));
    localStorage.setItem("starborn.diary", "Dear diary, today I felt tender");
    field("hatch").hidden = true;
    field("companion").hidden = false;
    field("cName").textContent = "Vesper";
    field("diaryEntries").textContent = "Dear diary, today I felt tender";
    const fetchImpl = vi.fn(async () => ok());
    openBugReport({ fetchImpl });
    field("bugMessage").value = "It broke";
    await submit();
    const sent = fetchImpl.mock.calls[0][1].body;
    for (const secret of ["Vesper", "1999", "Perth", "tender", "diary"]) expect(sent).not.toContain(secret);
  });

  it("names the screen in plain words: hatchery or companion, the Sky & Room view, and an open phone or call", () => {
    field("hatch").hidden = false;
    expect(screenLabel()).toBe("hatchery");
    field("hatch").hidden = true;
    field("roomTab").setAttribute("aria-pressed", "true");
    expect(screenLabel()).toBe("companion, room");
    const phone = field("phoneDialog");
    phone.setAttribute("open", "");
    phone.dataset.screen = "lock";
    expect(screenLabel()).toBe("companion, room, phone lock");
  });
});

describe("words and the record", () => {
  const BANNED = /\bwaiting\b|\bbehind\b/i;
  it("has no emoji and none of the banned words in the form, the page or the new files", () => {
    const strings = Object.values(BUG_COPY).join("\n");
    for (const text of [strings, read("src/bugReport.ts"), read("src/bugReportCopy.ts"), read("server/bugReport.ts"), read("tests/bug-report.test.ts"), read("tests/bug-report-ui.test.ts"), read("migrations/0005_bug_reports.sql")]) {
      expect(text).not.toMatch(EMOJI);
    }
    expect(strings).not.toMatch(BANNED);
  });

  it("adds one changelog line in CHANGELOG.md and changelog.html, in plain words with no names or credits", () => {
    for (const text of [read("CHANGELOG.md"), read("changelog.html")]) {
      expect(text).toContain("A Report a bug button");
      expect(text).toContain("Starborn Companion now has a Report a bug button in the footer.");
    }
    const section = read("CHANGELOG.md").split("## 14 December 2026")[0];
    expect(section).toContain("## 15 December 2026");
    expect(section).not.toMatch(BANNED);
    expect(section).not.toMatch(EMOJI);
    expect(section).not.toMatch(/\bKimi\b|\bKojima\b|\bDirk\b|\bClaude\b/);
  });
});
