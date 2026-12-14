/*
 * Starborn admin page (ADMIN-AND-GALLERY-SPEC.md section 5). Static, behind Cloudflare Access, and the server
 * checks the Access token again on every /api/v1/admin call. Player-typed text is only ever set with
 * textContent: this file never parses strings as HTML.
 */
(function () {
  "use strict";
  var API = "../api/v1/admin/";
  var REFRESH_MS = 30000;
  var ITEMS_BASE = "../art/items/";
  /* Companion art, the same wearable Starling as the room: the Sun sign's standing outfit, a soft chin shadow clipped to
     the outfit, the Moon sign's head on the outfit's head point, then the front collar strip on top (src/room/spriteArt.ts).
     Sizes and anchors come from src/room/art/wearable.json; tests/admin-gallery.test.ts keeps these in step. */
  var ART = {"outfits":{"aries":{"size":[265,281],"headAnchor":[104,48]},"taurus":{"size":[265,281],"headAnchor":[104,48]},"gemini":{"size":[265,281],"headAnchor":[104,48]},"cancer":{"size":[265,281],"headAnchor":[101,48]},"leo":{"size":[265,281],"headAnchor":[91,48]},"virgo":{"size":[265,281],"headAnchor":[99,48]},"libra":{"size":[265,281],"headAnchor":[106,48]},"scorpio":{"size":[265,281],"headAnchor":[102,48]},"sagittarius":{"size":[265,281],"headAnchor":[94,48]},"capricorn":{"size":[265,281],"headAnchor":[108,48]},"aquarius":{"size":[265,281],"headAnchor":[110,48]},"pisces":{"size":[265,281],"headAnchor":[128,48]}},"heads":{"aries":{"size":[236,180],"neckAnchor":[118,160]},"taurus":{"size":[236,191],"neckAnchor":[122,172]},"gemini":{"size":[200,232],"neckAnchor":[100,205]},"cancer":{"size":[236,250],"neckAnchor":[118,217]},"leo":{"size":[236,232],"neckAnchor":[120,205]},"virgo":{"size":[236,242],"neckAnchor":[124,218]},"libra":{"size":[236,179],"neckAnchor":[120,155]},"scorpio":{"size":[236,303],"neckAnchor":[123,251]},"sagittarius":{"size":[236,248],"neckAnchor":[112,222]},"capricorn":{"size":[236,248],"neckAnchor":[128,220]},"aquarius":{"size":[236,236],"neckAnchor":[117,204]},"pisces":{"size":[234,196],"neckAnchor":[122,158]}},"chinShadow":{"color":"#150c1f","opacity":0.42,"offset":[0,4],"blur":5}};
  var SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var CONFIRM_TEXT = "This deletes the shared card for everyone in its circles. The player keeps their companion.";

  var state = { tab: "cards", cards: [], pending: [], confirming: null, busy: false, more: false, timer: 0, bugFilter: "all", newBugs: 0 };
  var grid, pill, statusLine, loadMore, tabs, totalsLine;

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function button(text, onClick, className) {
    var node = el("button", className, text);
    node.type = "button";
    node.addEventListener("click", onClick);
    return node;
  }
  function say(text) { statusLine.textContent = text || ""; }
  var images = {};
  function loadImage(src) {
    if (!images[src]) {
      images[src] = new Promise(function (resolve, reject) {
        var img = new Image();
        img.decoding = "async";
        img.onload = function () { resolve(img); };
        img.onerror = function () { delete images[src]; reject(new Error("image")); };
        img.src = src;
      });
    }
    return images[src];
  }
  function canvas(w, h) {
    var node = document.createElement("canvas");
    node.width = w; node.height = h;
    return node;
  }
  function layout(moon, sun) {
    var o = ART.outfits[sun], h = ART.heads[moon];
    var hx = o.headAnchor[0] - h.neckAnchor[0], hy = o.headAnchor[1] - h.neckAnchor[1];
    var left = Math.min(0, hx), top = Math.min(0, hy);
    var right = Math.max(o.size[0], hx + h.size[0]), bottom = Math.max(o.size[1], hy + h.size[1]);
    return { w: right - left, h: bottom - top, ox: -left, oy: -top, hx: hx - left, hy: hy - top };
  }
  var worn = {};
  function wornSprite(moon, sun) {
    var key = moon + "_" + sun;
    if (worn[key]) return worn[key];
    var p = Promise.all([
      loadImage(ITEMS_BASE + "outfits/outfit-" + sun + "-standing.webp"),
      loadImage(ITEMS_BASE + "heads/head-" + moon + ".webp"),
      loadImage(ITEMS_BASE + "collars/collar-front-" + sun + ".webp")
    ]).then(function (imgs) {
      var L = layout(moon, sun), cs = ART.chinShadow;
      var out = canvas(L.w, L.h), ctx = out.getContext("2d");
      ctx.drawImage(imgs[0], L.ox, L.oy);
      // Chin shadow: the head's silhouette, moved down and blurred, kept only where the outfit is painted.
      var shade = canvas(L.w, L.h), sc = shade.getContext("2d"), far = L.w * 2;
      sc.shadowColor = cs.color;
      sc.shadowBlur = cs.blur * 2;
      sc.shadowOffsetX = far + cs.offset[0];
      sc.shadowOffsetY = cs.offset[1];
      sc.drawImage(imgs[1], L.hx - far, L.hy);
      sc.shadowColor = "transparent";
      sc.globalCompositeOperation = "destination-in";
      sc.drawImage(imgs[0], L.ox, L.oy);
      ctx.globalAlpha = cs.opacity;
      ctx.drawImage(shade, 0, 0);
      ctx.globalAlpha = 1;
      ctx.drawImage(imgs[1], L.hx, L.hy);
      ctx.drawImage(imgs[2], L.ox, L.oy);
      return out;
    });
    worn[key] = p;
    p.catch(function () { delete worn[key]; });
    return p;
  }

  function art(card) {
    var moon = String(card.moon || "").toLowerCase();
    var sun = String(card.sun || "").toLowerCase();
    var box = el("div", "art");
    box.setAttribute("role", "img");
    box.setAttribute("aria-label", card.sun + " Sun outfit, " + card.moon + " Moon");
    if (!ART.heads[moon] || !ART.outfits[sun] || SIGNS.indexOf(card.sun) < 0) return box;
    var L = layout(moon, sun);
    box.style.aspectRatio = L.w + " / " + L.h;
    wornSprite(moon, sun).then(function (canvas) {
      var copy = el("canvas");
      copy.width = canvas.width; copy.height = canvas.height;
      copy.getContext("2d").drawImage(canvas, 0, 0);
      box.append(copy);
    }, function () { /* no art: the card still shows everything else */ });
    return box;
  }

  function longDate(day) {
    var p = String(day || "").split("-").map(Number);
    return p.length === 3 && MONTHS[p[1] - 1] ? p[2] + " " + MONTHS[p[1] - 1] + " " + p[0] : String(day || "");
  }
  function when(iso) {
    var d = new Date(iso);
    return isNaN(d.getTime()) ? String(iso || "") : d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  }

  /* A bug report from the player's "Report a bug" form: what they typed (text only) and basic device info. */
  function bugNode(report) {
    var node = el("article", "card bug");
    node.dataset.id = report.id;
    var isNew = report.status !== "read";
    node.dataset.read = isNew ? "false" : "true";
    var head = el("div", "badges");
    head.append(el("span", isNew ? "badge" : "badge off", isNew ? "New" : "Read"));
    node.append(head);
    node.append(el("p", "meta", "Sent " + when(report.createdAt)));
    node.append(el("p", "bug-message", report.message));
    if (report.steps) {
      node.append(el("p", "meta", "What they were doing"));
      node.append(el("p", "bug-message", report.steps));
    }
    var c = report.context || {};
    var lines = [
      c.commit ? "Version " + c.commit : "",
      c.page || c.screen ? "Screen " + [c.page, c.screen].filter(Boolean).join(" · ") : "",
      c.viewport ? "Window " + c.viewport + (c.screenSize ? " on a " + c.screenSize + " screen" : "") + (c.pixelRatio ? " at " + c.pixelRatio + "x" : "") : "",
      c.theme ? "Theme " + c.theme : "",
      c.userAgent ? "Browser " + c.userAgent : ""
    ].filter(Boolean);
    lines.forEach(function (line) { node.append(el("p", "meta", line)); });
    if (!isNew && report.readAt) node.append(el("p", "meta", "Marked as read " + when(report.readAt)));
    var actions = el("div", "actions");
    var toggle = button(isNew ? "Mark as read" : "Mark as new", function () { markBug(report, isNew); });
    toggle.dataset.action = "bug-read";
    actions.append(toggle);
    node.append(actions);
    return node;
  }

  /* Count of new reports and the New / All filter, shown in the totals line while the Bug reports tab is open. */
  function showBugTotals() {
    if (!totalsLine) return;
    var n = Number(state.newBugs) || 0;
    var filters = el("span", "bug-filters");
    filters.setAttribute("role", "group");
    filters.setAttribute("aria-label", "Show");
    [["new", "New"], ["all", "All"]].forEach(function (pair) {
      var b = button(pair[1], function () { setBugFilter(pair[0]); }, "filter");
      b.setAttribute("aria-pressed", state.bugFilter === pair[0] ? "true" : "false");
      filters.append(b);
    });
    totalsLine.replaceChildren(chip(n, plural(n, "new report", "new reports"), "new-bugs"), filters);
  }

  function setBugFilter(filter) {
    if (state.tab !== "bugs" || state.bugFilter === filter) return;
    state.bugFilter = filter; state.cards = []; say(""); render(); load();
  }

  function markBug(report, read) {
    if (state.busy) return;
    state.busy = true;
    call("POST", "bug-reports/" + encodeURIComponent(report.id) + "/read", { read: read }).then(function (data) {
      report.status = read ? "read" : "new";
      report.readAt = read ? (data && data.readAt) || null : null;
      state.newBugs = Math.max(0, state.newBugs + (read ? -1 : 1));
      if (read && state.bugFilter === "new") state.cards = state.cards.filter(function (c) { return c.id !== report.id; });
      say(read ? "Report marked as read." : "Report marked as new.");
    }, function (e) { say(errorFor(e.status)); }).then(function () {
      state.busy = false;
      if (state.tab === "bugs") showBugTotals();
      render();
    });
  }

  function cardNode(card) {
    var node = el("article", "card");
    node.dataset.id = card.id;
    node.dataset.hidden = card.hidden ? "true" : "false";
    node.append(art(card));
    node.append(el("p", "name", card.name));
    node.append(el("p", "signs", card.sun + " Sun · " + card.moon + " Moon · " + card.rising + " Rising"));
    node.append(el("p", "meta", "Born in " + card.birthCity));
    node.append(el("p", "meta", "Hatched " + longDate(card.hatchedOn)));
    node.append(el("p", "meta", "Shared " + when(card.sharedAt)));
    node.append(el("p", "meta", card.circles === 1 ? "In 1 circle" : "In " + card.circles + " circles"));
    var badges = el("div", "badges");
    badges.append(el("span", card.gallery ? "badge" : "badge off", card.gallery ? "In gallery" : "Not in gallery"));
    if (card.hidden) badges.append(el("span", "badge hidden", "Hidden by team"));
    node.append(badges);
    var actions = el("div", "actions");
    actions.append(button(card.hidden ? "Restore" : "Hide from gallery", function () { hide(card, !card.hidden); }));
    actions.append(button("Remove card", function () { state.confirming = card.id; render(); }, "danger"));
    node.append(actions);
    if (state.confirming === card.id) {
      var box = el("div", "confirm");
      box.setAttribute("role", "alertdialog");
      box.append(el("p", undefined, CONFIRM_TEXT));
      var row = el("div", "actions");
      var yes = button("Remove card", function () { remove(card); }, "danger");
      row.append(yes, button("Keep card", function () { state.confirming = null; render(); }));
      box.append(row);
      node.append(box);
      queueMicrotask(function () { yes.focus(); });
    }
    return node;
  }

  /* Whole-table counts from the server (counts only). textContent only, like the rest of this page. */
  function plural(n, one, many) { return n === 1 ? one : many; }
  function chip(n, label, extra) {
    var span = document.createElement("span");
    span.className = "total" + (extra ? " " + extra : "");
    var num = document.createElement("strong");
    num.textContent = String(n);
    span.append(num, document.createTextNode(label));
    return span;
  }
  function showTotals(t) {
    if (!t || !totalsLine) return;
    var shared = Number(t.shared) || 0, gallery = Number(t.gallery) || 0, hidden = Number(t.hidden) || 0;
    var chips = [chip(shared, plural(shared, "shared companion", "shared companions")), chip(gallery, "in the gallery")];
    if (hidden > 0) chips.push(chip(hidden, "hidden", "ember"));
    totalsLine.replaceChildren.apply(totalsLine, chips);
  }

  function render() {
    grid.replaceChildren.apply(grid, state.cards.map(state.tab === "bugs" ? bugNode : cardNode));
    grid.dataset.tab = state.tab;
    if (state.cards.length === 0 && !statusLine.textContent) say(state.tab === "bugs" ? (state.bugFilter === "new" ? "No new bug reports." : "No bug reports yet.") : state.tab === "gallery" ? "Nobody has ticked the gallery yet." : "No shared cards yet.");
    var n = state.pending.length;
    pill.hidden = n === 0;
    pill.textContent = n + " new";
    loadMore.hidden = !state.more;
    tabs.cards.setAttribute("aria-selected", state.tab === "cards" ? "true" : "false");
    tabs.gallery.setAttribute("aria-selected", state.tab === "gallery" ? "true" : "false");
    tabs.bugs.setAttribute("aria-selected", state.tab === "bugs" ? "true" : "false");
  }

  function errorFor(status) {
    if (status === 404) return "You're not signed in as a Starborn admin. Sign in through Cloudflare Access and reload.";
    if (status === 503) return "The admin view isn't set up yet (Cloudflare Access settings are missing on the server).";
    if (status === 403) return "That change was refused: it has to come from this admin page.";
    if (status === 0) return "Can't reach the server right now.";
    return "Something went wrong on the server. Try again in a moment.";
  }

  function call(method, path, body) {
    var init = { method: method, credentials: "same-origin", cache: "no-store", headers: {} };
    if (body !== undefined) { init.headers["Content-Type"] = "application/json"; init.body = JSON.stringify(body); }
    return fetch(API + path, init).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (data) {
        if (!res.ok) { var e = new Error("http"); e.status = res.status; throw e; }
        return data;
      });
    }, function () { var e = new Error("offline"); e.status = 0; throw e; });
  }

  /* poll = the 30-second background refresh. The server does not log those (page open and tab switches are logged, at most once per 10 minutes). */
  function listPath(before, poll) {
    var base = state.tab === "bugs" ? "bug-reports" : state.tab === "gallery" ? "gallery" : "cards";
    var filter = state.tab === "bugs" && state.bugFilter === "new" ? "&filter=new" : "";
    return base + "?limit=50" + filter + (before ? "&before=" + encodeURIComponent(before) : "") + (poll ? "&poll=1" : "");
  }
  function cursor(card) { return state.tab === "bugs" ? card.createdAt : state.tab === "gallery" ? card.galleryAt : card.sharedAt; }
  function items(data) { return (data && (data.reports || data.cards)) || []; }

  function load() {
    state.pending = []; state.confirming = null;
    say("Loading…");
    var tab = state.tab;
    return call("GET", listPath()).then(function (data) {
      if (tab !== state.tab) return;
      state.cards = items(data); state.more = state.cards.length === 50;
      if (tab === "bugs") { state.newBugs = Number(data.newCount) || 0; showBugTotals(); } else showTotals(data.totals);
      say(""); render();
    }, function (e) { state.cards = []; state.more = false; render(); say(errorFor(e.status)); });
  }

  /* Every 30 seconds: cards already on screen update in place; new ones wait behind the "N new" pill. */
  function refresh() {
    if (document.hidden || state.busy) return;
    var tab = state.tab;
    call("GET", listPath(null, true)).then(function (data) {
      if (tab === "bugs") { state.newBugs = Number(data.newCount) || 0; showBugTotals(); } else showTotals(data.totals);
      if (tab !== state.tab) return;
      var list = items(data);
      var shown = new Map(state.cards.map(function (c) { return [c.id, c]; }));
      var fresh = new Set(list.map(function (c) { return c.id; }));
      var newest = state.cards.length ? cursor(state.cards[0]) : "";
      var pending = [];
      list.forEach(function (c) {
        if (shown.has(c.id)) Object.assign(shown.get(c.id), c);
        else if (!newest || cursor(c) >= newest) pending.push(c);
      });
      // A card gone from the newest page that would have been on it (deleted, unticked or hidden) leaves the list.
      var floor = list.length ? cursor(list[list.length - 1]) : "";
      state.cards = state.cards.filter(function (c) { return fresh.has(c.id) || (list.length === 50 && cursor(c) < floor); });
      state.pending = pending;
      if (state.confirming === null) render(); else { pill.hidden = pending.length === 0; pill.textContent = pending.length + " new"; }
    }, function () { /* try again next time */ });
  }

  function showPending() {
    state.cards = state.pending.concat(state.cards);
    state.pending = [];
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function hide(card, hidden) {
    if (state.busy) return;
    state.busy = true;
    call("POST", "cards/" + encodeURIComponent(card.id) + "/hide", { hidden: hidden }).then(function () {
      card.hidden = hidden;
      if (state.tab === "gallery" && hidden) state.cards = state.cards.filter(function (c) { return c.id !== card.id; });
      say(hidden ? card.name + " is hidden from the gallery." : card.name + " is back in the gallery.");
    }, function (e) { say(errorFor(e.status)); }).then(function () { state.busy = false; render(); });
  }

  function remove(card) {
    if (state.busy) return;
    state.busy = true;
    call("DELETE", "cards/" + encodeURIComponent(card.id)).then(function () {
      state.cards = state.cards.filter(function (c) { return c.id !== card.id; });
      state.confirming = null;
      say(card.name + "'s shared card is removed. The player keeps their companion.");
    }, function (e) { say(errorFor(e.status)); }).then(function () { state.busy = false; render(); });
  }

  function more() {
    var last = state.cards[state.cards.length - 1];
    if (!last) return;
    var tab = state.tab;
    call("GET", listPath(cursor(last))).then(function (data) {
      if (tab !== state.tab) return;
      var have = new Set(state.cards.map(function (c) { return c.id; }));
      var list = items(data);
      state.cards = state.cards.concat(list.filter(function (c) { return !have.has(c.id); }));
      state.more = list.length === 50;
      render();
    }, function (e) { say(errorFor(e.status)); });
  }

  function switchTab(tab) {
    if (state.tab === tab) return;
    state.tab = tab; state.cards = []; say(""); render(); load();
  }

  document.addEventListener("DOMContentLoaded", function () {
    grid = document.getElementById("grid");
    pill = document.getElementById("newPill");
    statusLine = document.getElementById("status");
    totalsLine = document.getElementById("totals");
    loadMore = document.getElementById("loadMore");
    tabs = { cards: document.getElementById("tab-cards"), gallery: document.getElementById("tab-gallery"), bugs: document.getElementById("tab-bugs") };
    tabs.cards.addEventListener("click", function () { switchTab("cards"); });
    tabs.gallery.addEventListener("click", function () { switchTab("gallery"); });
    tabs.bugs.addEventListener("click", function () { switchTab("bugs"); });
    pill.addEventListener("click", showPending);
    loadMore.addEventListener("click", more);
    load();
    state.timer = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) refresh(); });
  });
})();
