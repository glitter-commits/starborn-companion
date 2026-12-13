/*
 * Starborn admin page (ADMIN-AND-GALLERY-SPEC.md section 5). Static, behind Cloudflare Access, and the server
 * checks the Access token again on every /api/v1/admin call. Player-typed text is only ever set with
 * textContent: this file never parses strings as HTML.
 */
(function () {
  "use strict";
  var API = "../api/v1/admin/";
  var REFRESH_MS = 30000;
  var ART_BASE = "../art/pilot/";
  /* Companion art, the same 2.5D sprites as the room on main: the Moon sign's head on the standing body, with the
     robe tinted by the Sun's element (default element shade). Kept in step with src/room/pilot/anchors.json and
     src/room/bigThreeAvatar.ts ELEMENT_SHADES by tests/admin-gallery.test.ts. */
  var ART = {"body":{"file":"companion/body-standing.png","size":[265,281],"headAnchor":[91,48],"headScale":1.0,"headRotationDeg":0},"heads":{"aries":{"file":"companion/head-aries.png","size":[236,180],"neckAnchor":[118,174]},"taurus":{"file":"companion/head-taurus.png","size":[236,191],"neckAnchor":[122,186]},"gemini":{"file":"companion/head-gemini.png","size":[200,232],"neckAnchor":[100,227]},"cancer":{"file":"companion/head-cancer.png","size":[236,250],"neckAnchor":[118,231]},"leo":{"file":"companion/head-leo.png","size":[236,232],"neckAnchor":[120,219]},"virgo":{"file":"companion/head-virgo.png","size":[236,242],"neckAnchor":[124,232]},"libra":{"file":"companion/head-libra.png","size":[236,179],"neckAnchor":[120,174]},"scorpio":{"file":"companion/head-scorpio.png","size":[236,303],"neckAnchor":[118,284]},"sagittarius":{"file":"companion/head-sagittarius.png","size":[236,248],"neckAnchor":[136,243]},"capricorn":{"file":"companion/head-capricorn.png","size":[236,248],"neckAnchor":[144,234]},"aquarius":{"file":"companion/head-aquarius.png","size":[236,236],"neckAnchor":[117,230]},"pisces":{"file":"companion/head-pisces.png","size":[234,196],"neckAnchor":[122,182]}},"robe":{"fire":"#e86a58","earth":"#3db88c","air":"#9fa8ff","water":"#38b6e6"}};
  var SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
  var ELEMENTS = ["fire", "earth", "air", "water"];
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var CONFIRM_TEXT = "This deletes the shared card for everyone in its circles. The player keeps their companion.";

  var state = { tab: "cards", cards: [], pending: [], confirming: null, busy: false, more: false, timer: 0 };
  var grid, pill, statusLine, loadMore, tabs;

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
  function pct(v, total) { return (Math.round((v / total) * 1e4) / 100) + "%"; }
  function url(file) { return ART_BASE + file.replace(/\.png$/, ".webp"); }

  function art(card) {
    var moon = String(card.moon || "").toLowerCase();
    var head = ART.heads[moon];
    var body = ART.body;
    var box = el("div", "art");
    box.setAttribute("role", "img");
    box.setAttribute("aria-label", card.sun + " Sun robe, " + card.moon + " Moon head");
    if (!head) return box;
    var hs = body.headScale;
    var hx = body.headAnchor[0] - head.neckAnchor[0] * hs;
    var hy = body.headAnchor[1] - head.neckAnchor[1] * hs;
    var hw = head.size[0] * hs, hh = head.size[1] * hs;
    var minX = Math.min(0, hx), minY = Math.min(0, hy);
    var w = Math.max(body.size[0], hx + hw) - minX, h = Math.max(body.size[1], hy + hh) - minY;
    box.style.aspectRatio = w + " / " + h;
    var place = function (node, x, y, bw, bh) {
      node.style.left = pct(x - minX, w); node.style.top = pct(y - minY, h);
      node.style.width = pct(bw, w); node.style.height = pct(bh, h);
    };
    var bodyImg = el("img"); bodyImg.alt = ""; bodyImg.decoding = "async"; bodyImg.loading = "lazy"; bodyImg.src = url(body.file);
    place(bodyImg, 0, 0, body.size[0], body.size[1]);
    var element = ELEMENTS[SIGNS.indexOf(card.sun) % 4] || "fire";
    var robe = el("div", "robe");
    robe.style.backgroundColor = ART.robe[element];
    robe.style.maskImage = 'url("' + url(body.file) + '")';
    robe.style.webkitMaskImage = robe.style.maskImage;
    place(robe, 0, 0, body.size[0], body.size[1]);
    var headImg = el("img"); headImg.alt = ""; headImg.decoding = "async"; headImg.loading = "lazy"; headImg.src = url(head.file);
    place(headImg, hx, hy, hw, hh);
    if (body.headRotationDeg) {
      headImg.style.transformOrigin = pct(head.neckAnchor[0] * hs, hw) + " " + pct(head.neckAnchor[1] * hs, hh);
      headImg.style.transform = "rotate(" + body.headRotationDeg + "deg)";
    }
    box.append(bodyImg, robe, headImg);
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

  function render() {
    grid.replaceChildren.apply(grid, state.cards.map(cardNode));
    if (state.cards.length === 0 && !statusLine.textContent) say(state.tab === "gallery" ? "Nobody has ticked the gallery yet." : "No shared cards yet.");
    var n = state.pending.length;
    pill.hidden = n === 0;
    pill.textContent = n + " new";
    loadMore.hidden = !state.more;
    tabs.cards.setAttribute("aria-selected", state.tab === "cards" ? "true" : "false");
    tabs.gallery.setAttribute("aria-selected", state.tab === "gallery" ? "true" : "false");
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

  function listPath(before) {
    var base = state.tab === "gallery" ? "gallery" : "cards";
    return base + "?limit=50" + (before ? "&before=" + encodeURIComponent(before) : "");
  }
  function cursor(card) { return state.tab === "gallery" ? card.galleryAt : card.sharedAt; }

  function load() {
    state.pending = []; state.confirming = null;
    say("Loading…");
    var tab = state.tab;
    return call("GET", listPath()).then(function (data) {
      if (tab !== state.tab) return;
      state.cards = data.cards; state.more = data.cards.length === 50;
      say(""); render();
    }, function (e) { state.cards = []; state.more = false; render(); say(errorFor(e.status)); });
  }

  /* Every 30 seconds: cards already on screen update in place; new ones wait behind the "N new" pill. */
  function refresh() {
    if (document.hidden || state.busy) return;
    var tab = state.tab;
    call("GET", listPath()).then(function (data) {
      if (tab !== state.tab) return;
      var shown = new Map(state.cards.map(function (c) { return [c.id, c]; }));
      var fresh = new Set(data.cards.map(function (c) { return c.id; }));
      var newest = state.cards.length ? cursor(state.cards[0]) : "";
      var pending = [];
      data.cards.forEach(function (c) {
        if (shown.has(c.id)) Object.assign(shown.get(c.id), c);
        else if (!newest || cursor(c) >= newest) pending.push(c);
      });
      // A card gone from the newest page that would have been on it (deleted, unticked or hidden) leaves the list.
      var floor = data.cards.length ? cursor(data.cards[data.cards.length - 1]) : "";
      state.cards = state.cards.filter(function (c) { return fresh.has(c.id) || (data.cards.length === 50 && cursor(c) < floor); });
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
      state.cards = state.cards.concat(data.cards.filter(function (c) { return !have.has(c.id); }));
      state.more = data.cards.length === 50;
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
    loadMore = document.getElementById("loadMore");
    tabs = { cards: document.getElementById("tab-cards"), gallery: document.getElementById("tab-gallery") };
    tabs.cards.addEventListener("click", function () { switchTab("cards"); });
    tabs.gallery.addEventListener("click", function () { switchTab("gallery"); });
    pill.addEventListener("click", showPending);
    loadMore.addEventListener("click", more);
    load();
    state.timer = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) refresh(); });
  });
})();
